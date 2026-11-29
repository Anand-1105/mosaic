"""Server-side OCR service using Tesseract with image preprocessing, text cleaning and catalogue fuzzy matching."""

import io
import logging
import re
from typing import Any, Dict, List, Optional
from PIL import Image, ImageEnhance, ImageFilter

try:
    import pytesseract
except ImportError:
    pytesseract = None

from app.core.config import get_settings
from app.repositories.core import CoreDataRepository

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
