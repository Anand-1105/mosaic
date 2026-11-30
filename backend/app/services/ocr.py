"""Server-side OCR service using Tesseract with image preprocessing, text cleaning and catalogue fuzzy matching."""

import io
import logging
import re
from typing import Any, Dict, List, Optional, Tuple
from PIL import Image, ImageEnhance, ImageFilter

try:
    import pytesseract
except ImportError:
    pytesseract = None

from app.core.config import get_settings
from app.repositories.core import CoreDataRepository
from app.schemas.phase8a import (
    ExtractedLabelFields,
    PanelExtractionDetail,
    ScannerCategory,
)

logger = logging.getLogger(__name__)


class OcrService:
    def __init__(self, repo: CoreDataRepository) -> None:
        self.repo = repo
        self.settings = get_settings()
        if self.settings.TESSERACT_CMD and pytesseract:
            pytesseract.pytesseract.tesseract_cmd = self.settings.TESSERACT_CMD

    def preprocess_image(self, image_bytes: bytes) -> Image.Image:
        """Apply grayscale, contrast enhancement, and slight sharpening for optimal OCR extraction."""
        image = Image.open(io.BytesIO(image_bytes))
        if image.mode != "L":
            image = image.convert("L")

        # Contrast enhancement
        enhancer = ImageEnhance.Contrast(image)
        image = enhancer.enhance(1.8)

        # Unsharp mask filter to define small ingredient font edges
        image = image.filter(ImageFilter.UnsharpMask(radius=2, percent=150, threshold=3))
        return image

    def extract_text(self, image_bytes: bytes) -> str:
        """Extract raw text from label image with fallback if Tesseract binary is not on host PATH."""
        if not pytesseract:
            return ""

        try:
            processed = self.preprocess_image(image_bytes)
            raw_text = pytesseract.image_to_string(processed, config="--oem 3 --psm 6")
            return self._clean_text(raw_text)
        except Exception as err:
            logger.warning("Tesseract execution failed or binary not found: %s", str(err))
            return ""

    def _clean_text(self, text: str) -> str:
        """Strip non-printable noise and normalize whitespace."""
        cleaned = re.sub(r"[^\x20-\x7E\n]", " ", text)
        cleaned = re.sub(r" +", " ", cleaned)
        cleaned = "\n".join([line.strip() for line in cleaned.split("\n") if line.strip()])
        return cleaned

    def parse_label_and_match_catalogue(self, extracted_text: str) -> Dict[str, Any]:
        """
        Analyze extracted label text, identify candidate products from verified catalogue,
        compute confidence score, and flag unverified medical/dosage claims.
        """
        all_prods = self.repo.list_products()
        lower_text = extracted_text.lower()

        best_match = None
        best_score = 0

        for p in all_prods:
            score = 0
            # Brand match
            if p.brand_id.replace("_", " ") in lower_text or p.brand_name.lower() in lower_text:
                score += 30

            # Title keyword matching
            title_words = [w for w in p.title.lower().split() if len(w) > 3]
            for w in title_words:
                if w in lower_text:
                    score += 15

            # Key active matching
            detail = self.repo.get_product(p.id)
            if detail:
                for ing in detail.ingredients:
                    ing_token = ing.name.lower().split()[0]
                    if len(ing_token) > 3 and ing_token in lower_text:
                        score += 20

            if score > best_score:
                best_score = score
                best_match = detail

        # Calculate confidence percentage (capped at 98%)
        confidence = min(98.0, float(best_score)) if best_match and best_score >= 25 else 0.0

        return {
            "raw_text": extracted_text,
            "matched_product": best_match,
            "confidence_score": confidence,
            "is_catalogue_verified": confidence >= 40.0,
            "uncertainty_warning": (
                None
                if confidence >= 40.0
                else "OCR output could not be reliably matched to our verified catalogue. Please review and edit the fields before saving."
            ),
        }

    # -------------------------------------------------------------------------
    # Phase 8A: Multi-Image Normalization, Field Extraction & Mismatch Detection
    # -------------------------------------------------------------------------
    def normalize_label_text(self, text: str) -> str:
        """
        Normalize OCR whitespace and line breaks without altering ingredient spellings,
        chemical names, or declared percentages/units (e.g., 10%, 5000 mcg).
        """
        if not text:
            return ""
        normalized = text.replace("\r\n", "\n").replace("\r", "\n")
        # Fix common OCR pipe/bullet artifacts while keeping decimal numbers and percentages intact
        normalized = re.sub(r"[|•·]", ",", normalized)
        normalized = re.sub(r"[ \t]+", " ", normalized)
        normalized = re.sub(r"\n{3,}", "\n\n", normalized)
        return "\n".join(line.strip() for line in normalized.split("\n") if line.strip())

    def detect_multi_panel_mismatch(self, panel_texts: List[Tuple[str, str]]) -> Tuple[bool, Optional[str]]:
        """
        Detect when multiple uploaded photographs appear to belong to different products
        (e.g., Front shows Man Matters and Ingredients panel shows Be Bodywise or CeraVe).
        """
        known_brands = [
            "man matters",
            "be bodywise",
            "little joys",
            "minimalist",
            "cerave",
            "cetaphil",
            "la roche",
            "the ordinary",
            "neutrogena",
            "mamaearth",
            "plum",
            "dot & key",
            "ensure",
            "pediasure",
            "optimum nutrition",
        ]
        detected_brands_per_panel: List[Tuple[str, str]] = []
        for panel_type, txt in panel_texts:
            low = txt.lower()
            for b in known_brands:
                if b in low:
                    detected_brands_per_panel.append((panel_type, b))

        distinct_brands = {b for _, b in detected_brands_per_panel}
        if len(distinct_brands) > 1:
            brands_str = " vs ".join(sorted(distinct_brands))
            return True, (
                f"Uploaded label panels appear to mention conflicting brands ({brands_str}). "
                "Please confirm all photos belong to the same product before running analysis."
            )
        return False, None

    def extract_structured_label_fields(self, raw_text: str) -> ExtractedLabelFields:
        """
        Deterministically extract structured fields from normalized OCR text.
        Never manufactures missing values or assumes concentrations from INCI order.
        """
        text = self.normalize_label_text(raw_text)
        lines = [ln.strip() for ln in text.split("\n") if ln.strip()]

        product_name: Optional[str] = None
        brand: Optional[str] = None
        ingredient_list: List[str] = []
        declared_concentrations: Dict[str, str] = {}
        nutrition_facts: Dict[str, str] = {}
        serving_size: Optional[str] = None
        allergen_declarations: List[str] = []
        intended_age_range: Optional[str] = None
        usage_directions: Optional[str] = None
        warnings_and_precautions: List[str] = []
        manufacturer_claims: List[str] = []

        # Brand recognition
        known_brand_map = {
            "man matters": "Man Matters",
            "be bodywise": "Be Bodywise",
            "little joys": "Little Joys",
            "cerave": "CeraVe",
            "the ordinary": "The Ordinary",
            "minimalist": "Minimalist",
            "cetaphil": "Cetaphil",
            "neutrogena": "Neutrogena",
            "pediasure": "PediaSure",
            "ensure": "Ensure",
        }
        low_full = text.lower()
        for key, canonical in known_brand_map.items():
            if key in low_full:
                brand = canonical
                break

        brand_match = re.search(r"(?:brand|manufactured by|marketed by)\s*[:\-]\s*([^\n]+)", text, re.IGNORECASE)
        if not brand and brand_match:
            brand = brand_match.group(1).strip()[:80]

        name_match = re.search(r"(?:product name|product)\s*[:\-]\s*([^\n]+)", text, re.IGNORECASE)
        if name_match:
            product_name = name_match.group(1).strip()[:140]
        elif lines:
            first = lines[0]
            if not re.match(r"^(ingredients?|nutrition facts?|directions?|warnings?)\b", first, re.IGNORECASE):
                product_name = first[:120]

        # Ingredients extraction
        ing_block_match = re.search(
            r"(?:key\s+)?ingredients?\s*[:\-]?\s*([^\n]+(?:\n(?!(?:directions?|usage|how to use|warnings?|precautions?|caution|nutrition|serving|allergen))[^\n]+)*)",
            text,
            re.IGNORECASE,
        )
        if ing_block_match:
            raw_ings = ing_block_match.group(1)
            raw_parts = re.split(r"[,;\n]+", raw_ings)
            for part in raw_parts:
                cleaned = part.strip(" .-:")
                if cleaned and len(cleaned) >= 2 and not cleaned.lower().startswith("contains"):
                    ingredient_list.append(cleaned)

        # Declared concentration extraction ONLY when explicit unit (% / mg / mcg / g / IU) appears next to a name
        conc_patterns = re.finditer(
            r"([A-Za-z][A-Za-z0-9\-\s]{1,35}?)\s*(?:\(|:|\-|\s)\s*(\d+(?:\.\d+)?\s*(?:%|mg|mcg|ug|g|IU))\b",
            text,
            re.IGNORECASE,
        )
        for m in conc_patterns:
            ing_name = m.group(1).strip(" :-(")
            qty = m.group(2).strip()
            if len(ing_name) >= 3 and ing_name.lower() not in {"net", "serving", "size", "apply", "take", "per"}:
                declared_concentrations[ing_name] = qty

        # Reversed pattern e.g. "10% Niacinamide", "3% Redensyl", "5000 mcg D-Biotin"
        rev_patterns = re.finditer(
            r"\b(\d+(?:\.\d+)?\s*(?:%|mg|mcg|IU))\s+([A-Za-z][A-Za-z0-9\-\s]{2,32})(?=,|\.|&|\band\b|\n|$)",
            text,
            re.IGNORECASE,
        )
        for m in rev_patterns:
            qty = m.group(1).strip()
            ing_name = m.group(2).strip(" ,.-")
            if ing_name.lower() not in {"daily", "per", "of", "in", "for"} and ing_name not in declared_concentrations:
                declared_concentrations[ing_name] = qty
                if not any(ing_name.lower() in existing.lower() for existing in ingredient_list):
                    ingredient_list.append(f"{ing_name} ({qty})")

        # Nutrition facts
        nut_matches = re.finditer(
            r"\b(Energy|Calories|Protein|Carbohydrates?|Sugar|Added Sugars?|Fat|Calcium|Iron|Zinc|Vitamin\s+[A-Z0-9]+|DHA|Fiber)\s*[:\-]?\s*(\d+(?:\.\d+)?\s*(?:kcal|g|mg|mcg|IU|%))",
            text,
            re.IGNORECASE,
        )
        for m in nut_matches:
            nutrition_facts[m.group(1).strip()] = m.group(2).strip()

        # Serving size
        serv_match = re.search(r"serving size\s*[:\-]\s*([^\n]+)", text, re.IGNORECASE)
        if serv_match:
            serving_size = serv_match.group(1).strip()[:80]

        # Allergens
        allergy_match = re.findall(r"(?:allergen[s]?|contains)\s*[:\-]?\s*([^\n]+)", text, re.IGNORECASE)
        for am in allergy_match:
            if any(k in am.lower() for k in ["nut", "almond", "walnut", "peanut", "milk", "dairy", "soy", "gluten", "wheat", "egg", "fish", "shellfish", "millet"]):
                allergen_declarations.append(am.strip())

        # Intended age range
        age_match = re.search(
            r"(?:ages?\s*\d+\s*(?:\-|to|\+)\s*\d*\+?|for\s+children\s*(?:aged)?\s*\d+[^\n,]*|adults?\s*(?:only|18\+)|18\+\s*years|not\s+for\s+children)",
            text,
            re.IGNORECASE,
        )
        if age_match:
            intended_age_range = age_match.group(0).strip()

        # Usage directions
        dir_match = re.search(
            r"(?:directions?(?:\s+for\s+use)?|usage|how\s+to\s+use|dosage)\s*[:\-]\s*([^\n]+(?:\n(?!(?:warnings?|caution|precautions?|ingredients?))[^\n]+)*)",
            text,
            re.IGNORECASE,
        )
        if dir_match:
            usage_directions = dir_match.group(1).strip()[:400]

        # Warnings / precautions
        warn_matches = re.findall(
            r"(?:warnings?|precautions?|caution)\s*[:\-]\s*([^\n]+)",
            text,
            re.IGNORECASE,
        )
        for wm in warn_matches:
            warnings_and_precautions.append(wm.strip())

        # Manufacturer claims
        for ln in lines:
            low_ln = ln.lower()
            if any(k in low_ln for k in ["clinically", "proven", "boosts", "reduces", "supports", "promotes", "100% natural", "sugar-free"]):
                if ln not in manufacturer_claims and len(ln) <= 200:
                    manufacturer_claims.append(ln)

        # Missing fields tracking
        missing_fields: List[str] = []
        if not product_name:
            missing_fields.append("product_name")
        if not brand:
            missing_fields.append("brand")
        if not ingredient_list:
            missing_fields.append("ingredient_list")
        if not declared_concentrations:
            missing_fields.append("declared_concentrations")
        if not usage_directions:
            missing_fields.append("usage_directions")
        if not warnings_and_precautions:
            missing_fields.append("warnings_and_precautions")
        if not intended_age_range:
            missing_fields.append("intended_age_range")

        return ExtractedLabelFields(
            product_name=product_name,
            brand=brand,
            ingredient_list=ingredient_list[:35],
            declared_concentrations=declared_concentrations,
            nutrition_facts=nutrition_facts,
            serving_size=serving_size,
            allergen_declarations=allergen_declarations,
            intended_age_range=intended_age_range,
            usage_directions=usage_directions,
            warnings_and_precautions=warnings_and_precautions,
            manufacturer_claims=manufacturer_claims[:6],
            missing_fields=missing_fields,
        )

    def suggest_category_from_text(self, text: str, fields: ExtractedLabelFields) -> Tuple[ScannerCategory, Optional[str], float]:
        """Heuristically suggest category + subcategory + confidence from OCR text and fields."""
        low = text.lower()
        nutrition_hits = sum(
            1 for k in ["nutrition", "serving", "kcal", "gummy", "gummies", "tablet", "capsule", "powder", "scoop", "multivitamin", "protein", "dha", "ragi", "ashwagandha", "biotin"]
            if k in low
        )
        hair_hits = sum(
            1 for k in ["hair", "scalp", "follicle", "redensyl", "procapil", "shampoo", "conditioner", "dandruff", "ketoconazole", "minoxidil", "hair oil"]
            if k in low
        )
        skin_hits = sum(
            1 for k in ["skin", "face", "serum", "cleanser", "moisturiser", "moisturizer", "sunscreen", "spf", "niacinamide", "salicylic", "retinol", "hyaluronic", "pores", "acne"]
            if k in low
        )

        # Avoid confusion: biotin hair gummies is nutrition/haircare nutrition if gummies/tablet/serving
        if fields.nutrition_facts or fields.serving_size or nutrition_hits >= 2:
            subcat = "Children's nutrition" if ("child" in low or "kids" in low or "little joys" in low) else (
                "Multivitamin" if "multivitamin" in low else (
                    "Protein product" if "protein" in low else (
                        "Nutritional powder" if ("powder" in low or "scoop" in low or "mix" in low) else "Packaged nutrition product"
                    )
                )
            )
            conf = min(0.95, 0.5 + 0.15 * max(nutrition_hits, 1))
            return "nutrition", subcat, conf

        if hair_hits > skin_hits and hair_hits >= 1:
            subcat = "Scalp treatment" if ("tonic" in low or "scalp" in low) else (
                "Shampoo" if "shampoo" in low else (
                    "Conditioner" if "conditioner" in low else (
                        "Hair oil" if "oil" in low else "Hair serum"
                    )
                )
            )
            conf = min(0.95, 0.45 + 0.15 * hair_hits)
            return "haircare", subcat, conf

        if skin_hits >= 1:
            subcat = "Serum" if "serum" in low else (
                "Cleanser" if ("cleanser" in low or "face wash" in low) else (
                    "Sunscreen" if ("sunscreen" in low or "spf" in low) else (
                        "Moisturiser" if ("moistur" in low or "cream" in low) else "Treatment"
                    )
                )
            )
            conf = min(0.95, 0.45 + 0.15 * skin_hits)
            return "skincare", subcat, conf

        return "unknown", None, 0.25

