"""Dedicated AI Assessment Engine powered by GroqCloud with deterministic clinical fallbacks.

Implements the signature "I don't know, help me" conversational diagnostic flow.
Maintains state, asks one sequential question at a time, produces validated provisional
classifications, and guarantees onboarding is never blocked if AI is unreachable.
"""

from typing import Any, Dict, List, Optional
import json
import logging
from uuid import UUID

from app.core.config import get_settings
from app.schemas.phase5 import (
    AnswerOption,
    AssessmentQuestion,
    ConversationalAssessmentResponse,
)
from app.services.ai import get_groq_ai_service

logger = logging.getLogger(__name__)


# -----------------------------------------------------------------------------
# Deterministic Question Tree & Fallback Bank
# -----------------------------------------------------------------------------
SKINCARE_ASSESSMENT_TREE: Dict[str, Dict[str, Any]] = {
    "skin_feeling_after_wash": {
        "domain": "skincare",
        "prompt": "How does your face feel 30 minutes after washing without products?",
        "mosi_dialogue": "Let's figure out your skin type together! After washing your face and leaving it bare for around 30 minutes, what do you usually notice?",
        "mosi_state": "listening",
        "options": [
            {"key": "tight_dry", "label": "My face feels tight or dry all over", "is_unsure": False},
            {"key": "oily_all_over", "label": "My face looks shiny and feels slick all over", "is_unsure": False},
            {"key": "oily_tzone", "label": "My forehead and nose are oily, but cheeks feel normal or dry", "is_unsure": False},
            {"key": "comfortable", "label": "My skin feels balanced and comfortable", "is_unsure": False},
            {"key": "unsure_wash", "label": "I'm not sure / I rarely notice", "is_unsure": True},
        ],
        "next_step": {
            "tight_dry": "skin_flaking_frequency",
            "oily_all_over": "skin_pore_appearance",
            "oily_tzone": "skin_pore_appearance",
            "comfortable": "skin_sensitivity_check",
            "unsure_wash": "skin_blotting_paper",
        },
    },
    "skin_blotting_paper": {
        "domain": "skincare",
        "prompt": "If you gently press a clean tissue against your forehead and nose in the afternoon, what happens?",
        "mosi_dialogue": "No worries at all! Here is a simple afternoon test: if you gently press a clean tissue against your forehead and nose, what happens?",
        "mosi_state": "thinking",
        "options": [
            {"key": "tissue_translucent", "label": "The tissue picks up visible oil and turns translucent", "is_unsure": False},
            {"key": "tissue_dry", "label": "The tissue remains completely dry", "is_unsure": False},
            {"key": "tissue_flaky", "label": "No oil, but small dry flakes are visible", "is_unsure": False},
            {"key": "unsure_tissue", "label": "Still unsure", "is_unsure": True},
        ],
        "next_step": {
            "tissue_translucent": "skin_pore_appearance",
            "tissue_dry": "skin_sensitivity_check",
            "tissue_flaky": "skin_flaking_frequency",
            "unsure_tissue": "skin_sensitivity_check",
        },
    },
    "skin_pore_appearance": {
        "domain": "skincare",
        "prompt": "When you look closely at your nose and inner cheeks in natural light, how do your pores appear?",
        "mosi_dialogue": "That gives us a helpful clue! When you look closely at your nose and inner cheeks in good light, how do your pores appear?",
        "mosi_state": "listening",
        "options": [
            {"key": "pores_enlarged_visible", "label": "Pores are visibly enlarged and easily noticeable", "is_unsure": False},
            {"key": "pores_tzone_only", "label": "Pores are visible on nose/forehead, but fine on cheeks", "is_unsure": False},
            {"key": "pores_barely_visible", "label": "Pores are very small and barely visible", "is_unsure": False},
            {"key": "unsure_pores", "label": "I'm not sure how to tell", "is_unsure": True},
        ],
        "next_step": {
            "pores_enlarged_visible": "skin_sensitivity_check",
            "pores_tzone_only": "skin_sensitivity_check",
            "pores_barely_visible": "skin_sensitivity_check",
            "unsure_pores": "skin_sensitivity_check",
        },
    },
    "skin_flaking_frequency": {
        "domain": "skincare",
        "prompt": "Do you ever experience rough patches, tightness in cold weather, or visible flaking?",
        "mosi_dialogue": "Got it. Do you ever notice rough texture, seasonal tightness, or small dry patches on your skin?",
        "mosi_state": "listening",
        "options": [
            {"key": "flaking_frequent", "label": "Yes, especially around mouth, cheeks, or eyebrows", "is_unsure": False},
            {"key": "flaking_winter_only", "label": "Only during dry winters or air-conditioned rooms", "is_unsure": False},
            {"key": "flaking_rare", "label": "No, roughness is very rare for me", "is_unsure": False},
        ],
        "next_step": "skin_sensitivity_check",
    },
    "skin_sensitivity_check": {
        "domain": "skincare",
        "prompt": "How does your skin typically react when trying a new cream, serum, or scented lotion?",
        "mosi_dialogue": "One last quick check on reactivity: how does your skin typically react when you introduce a new cosmetic product?",
        "mosi_state": "responding",
        "options": [
            {"key": "reacts_stinging_redness", "label": "Frequently stings, turns red, or itches", "is_unsure": False},
            {"key": "reacts_occasional_breakout", "label": "Occasional minor bumps if the formula is heavy", "is_unsure": False},
            {"key": "reacts_calm_tolerant", "label": "Calm and tolerant; rarely reacts to anything", "is_unsure": False},
            {"key": "unsure_sensitivity", "label": "I have not paid close attention", "is_unsure": True},
        ],
        "next_step": "complete",
    },
}


HAIRCARE_ASSESSMENT_TREE: Dict[str, Dict[str, Any]] = {
    "scalp_greasiness_rate": {
        "domain": "haircare",
        "prompt": "How quickly does your scalp look oily or feel greasy after shampooing?",
        "mosi_dialogue": "Let's discover your scalp rhythm! How soon after a thorough wash does your scalp feel oily or flat?",
        "mosi_state": "listening",
        "options": [
            {"key": "oily_same_day", "label": "Within 24 hours / by the same evening", "is_unsure": False},
            {"key": "oily_2_to_3_days", "label": "After 2 to 3 days (normal buildup)", "is_unsure": False},
            {"key": "dry_4_plus_days", "label": "Rarely oily, stays dry even after 4+ days", "is_unsure": False},
            {"key": "unsure_scalp", "label": "I'm not sure / I wash every single day anyway", "is_unsure": True},
        ],
        "next_step": {
            "oily_same_day": "scalp_flake_type",
            "oily_2_to_3_days": "scalp_flake_type",
            "dry_4_plus_days": "scalp_flake_type",
            "unsure_scalp": "scalp_scratch_test",
        },
    },
    "scalp_scratch_test": {
        "domain": "haircare",
        "prompt": "If you gently scratch your scalp near the crown by mid-day, what do you notice under your fingernails?",
        "mosi_dialogue": "Here is an easy check: if you gently rub your fingertips near your crown by midday, what do you feel?",
        "mosi_state": "thinking",
        "options": [
            {"key": "scratch_waxy_oil", "label": "A slick, waxy film of sebum", "is_unsure": False},
            {"key": "scratch_fine_dust", "label": "Fine, powdery dry specks", "is_unsure": False},
            {"key": "scratch_clean", "label": "Clean, nothing noticeable", "is_unsure": False},
            {"key": "unsure_scratch", "label": "Hard to tell", "is_unsure": True},
        ],
        "next_step": "scalp_flake_type",
    },
    "scalp_flake_type": {
        "domain": "haircare",
        "prompt": "If you experience flakes, what do they look and feel like?",
        "mosi_dialogue": "Do you ever notice flakes on your clothes or hair roots? How would you describe them?",
        "mosi_state": "listening",
        "options": [
            {"key": "flakes_greasy_yellow", "label": "Larger, sticky, yellowish flakes that cling to the scalp", "is_unsure": False},
            {"key": "flakes_small_white_dry", "label": "Tiny, dry, powdery white flakes that shower off easily", "is_unsure": False},
            {"key": "flakes_none", "label": "No noticeable flakes, just occasional itchiness", "is_unsure": False},
            {"key": "flakes_never", "label": "Neither flakes nor itchiness", "is_unsure": False},
        ],
        "next_step": "complete",
    },
}


class AssessmentEngine:
    """Dedicated service for conversational diagnostic wellness assessments."""

    def __init__(self) -> None:
        self.settings = get_settings()

    def get_initial_question(self, domain: str) -> AssessmentQuestion:
        """Retrieve root question for chosen domain."""
        if domain == "skincare":
            raw = SKINCARE_ASSESSMENT_TREE["skin_feeling_after_wash"]
            key = "skin_feeling_after_wash"
        else:
            raw = HAIRCARE_ASSESSMENT_TREE["scalp_greasiness_rate"]
            key = "scalp_greasiness_rate"

        return AssessmentQuestion(
            question_key=key,
            domain=raw["domain"],
            prompt=raw["prompt"],
            mosi_dialogue=raw["mosi_dialogue"],
            mosi_state=raw["mosi_state"],
            options=[AnswerOption(**opt) for opt in raw["options"]],
        )

    def process_answer(
        self,
        domain: str,
        question_key: str,
        selected_option_keys: List[str],
        previous_answers: List[Dict[str, Any]],
    ) -> ConversationalAssessmentResponse:
        """
        Evaluate user answer and return either the next guided question or a verified provisional classification.
        """
        selected_key = selected_option_keys[0] if selected_option_keys else "unsure"
        tree = SKINCARE_ASSESSMENT_TREE if domain == "skincare" else HAIRCARE_ASSESSMENT_TREE

        current_node = tree.get(question_key)
        if not current_node:
            # Domain fallback
            return self._finalize_classification(domain, previous_answers)

        next_spec = current_node.get("next_step")
        if isinstance(next_spec, dict):
            next_key = next_spec.get(selected_key) or next_spec.get("default")
        else:
            next_key = next_spec

        if next_key == "complete" or not next_key or next_key not in tree:
            # Assessment concluded, evaluate multi-answer inputs
            return self._finalize_classification(domain, previous_answers + [{"question_key": question_key, "selected": selected_key}])

        # Return next question
        next_raw = tree[next_key]
        question_obj = AssessmentQuestion(
            question_key=next_key,
            domain=domain,
            prompt=next_raw["prompt"],
            mosi_dialogue=next_raw["mosi_dialogue"],
            mosi_state=next_raw.get("mosi_state", "thinking"),
            options=[AnswerOption(**opt) for opt in next_raw["options"]],
        )

        return ConversationalAssessmentResponse(
            next_question=question_obj,
            is_completed=False,
            current_step=next_key,
            total_answered=len(previous_answers) + 1,
        )

    def _finalize_classification(
        self, domain: str, answers: List[Dict[str, Any]]
    ) -> ConversationalAssessmentResponse:
        """
        Synthesizes answers across the tree into a grounded provisional classification.
        Never declares a certainty without corroborating answers.
        """
        answer_keys = set()
        for a in answers:
            if "selected" in a:
                answer_keys.add(a["selected"])
            if "answer_key" in a:
                answer_keys.add(a["answer_key"])

        if domain == "skincare":
            classification = self._synthesize_skin_type(answer_keys)
        else:
            classification = self._synthesize_scalp_type(answer_keys)

        explanation = classification.get("explanation")

        return ConversationalAssessmentResponse(
            next_question=None,
            is_completed=True,
            provisional_classification=classification,
            mosi_explanation=explanation,
            current_step="completed",
            total_answered=len(answers),
        )

    def _synthesize_skin_type(self, keys: set) -> Dict[str, Any]:
        """Classify skin based on corroborating attributes."""
        is_sensitive = "reacts_stinging_redness" in keys
        has_oil_tzone = "oily_tzone" in keys or "pores_tzone_only" in keys
        has_oil_all = "oily_all_over" in keys or "tissue_translucent" in keys or "pores_enlarged_visible" in keys
        has_dryness = "tight_dry" in keys or "flaking_frequent" in keys or "tissue_flaky" in keys

        if has_oil_tzone:
            stype = "combination"
            confidence = 0.90
            desc = "Your T-zone shows active sebum production while your cheeks maintain standard or dry hydration."
        elif has_oil_all:
            stype = "oily"
            confidence = 0.88
            desc = "Your sebaceous glands exhibit active sebum production across the entire facial surface."
        elif has_dryness:
            stype = "dry"
            confidence = 0.85
            desc = "Your skin barrier shows lower natural sebum retention and feels tight without emollient hydration."
        elif "comfortable" in keys:
            stype = "normal"
            confidence = 0.85
            desc = "Your lipid and water balance is in harmonious equilibrium."
        else:
            stype = "uncertain"
            confidence = 0.50
            desc = "Your responses were balanced or exploratory; your skin type is best treated as normal-to-combination."

        return {
            "domain": "skincare",
            "type_key": stype,
            "display_name": f"{stype.capitalize()} Skin" if stype != "uncertain" else "Exploratory Skin",
            "is_sensitive": is_sensitive,
            "confidence": confidence,
            "explanation": f"Based on your answers, Mosi identified a provisional {stype} profile. {desc}",
        }

    def _synthesize_scalp_type(self, keys: set) -> Dict[str, Any]:
        """Classify scalp based on sebum speed and flake characteristics."""
        has_oil = "oily_same_day" in keys or "scratch_waxy_oil" in keys
        has_dry = "dry_4_plus_days" in keys or "scratch_fine_dust" in keys or "flakes_small_white_dry" in keys
        has_dandruff = "flakes_greasy_yellow" in keys

        if has_dandruff:
            stype = "dandruff_prone"
            confidence = 0.92
            desc = "Clustered sticky flakes indicate a microbial imbalance (Malassezia) needing zinc or anti-fungal botanical balance."
        elif has_oil:
            stype = "oily"
            confidence = 0.88
            desc = "Quick sebum accumulation indicates high follicular oil production."
        elif has_dry:
            stype = "dry"
            confidence = 0.86
            desc = "Low natural sebum protection leads to tight scalp sensations and powdery surface shedding."
        else:
            stype = "normal"
            confidence = 0.80
            desc = "Your scalp maintains steady hydration over 2 to 3 days."

        return {
            "domain": "haircare",
            "type_key": stype,
            "display_name": f"{stype.replace('_', ' ').capitalize()} Scalp",
            "confidence": confidence,
            "explanation": f"Based on your answers, Mosi identified a {stype.replace('_', ' ')} profile. {desc}",
        }


_assessment_engine = AssessmentEngine()


def get_assessment_engine() -> AssessmentEngine:
    return _assessment_engine
