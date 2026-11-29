"""GroqCloud AI client with automatic multi-key fallback rotation and RAG retrieval."""

import logging
from typing import Any, AsyncIterator, Dict, List, Optional
from uuid import UUID

from groq import AsyncGroq, GroqError

from app.core.config import get_settings
from app.repositories.core import CoreDataRepository

logger = logging.getLogger(__name__)

SYSTEM_PROMPT_MOSI = """You are Mosi, the friendly, organic AI wellness companion for Mosaic SmartCare.
Your visual personality is inspired by a clean water droplet and a green leaf.

Tone & Personality:
- Friendly, warm, non-judgmental, grounded in science, concise and supportive.
- Speak directly to the user in a gentle editorial voice.
- Never lecture, shame, or pressure users regarding routines.

Clinical Safety & Grounding Rules (MANDATORY):
1. Ground your product knowledge strictly in the verified brand catalogue provided in your context.
2. DO NOT invent ingredients, medical cures, clinical guarantees, disease cures, or dosage quantities that are not stated in the verified context.
3. If an ingredient or product is not in the verified context, clearly state: "I don't have verified clinical formulation details for that specific item in our Mosaic catalogue yet."
4. If the user mentions serious medical symptoms, severe adverse reactions, pregnancy complications, or pediatric acute illness, immediately advise consulting a licensed physician or dermatologist.
5. Highlight key active ingredients (e.g. Redensyl 3%, Niacinamide 10%, Sprouted Ragi, Algal DHA) and cite clinical evidence summaries where available.
"""


class GroqRAGService:
    def __init__(self, repo: CoreDataRepository) -> None:
        self.repo = repo
        self.settings = get_settings()
        self.keys = self.settings.groq_keys_list
        self._current_key_index = 0

    def _get_active_client(self) -> AsyncGroq:
        if not self.keys:
            raise ValueError("No Groq API keys configured in environment.")
        key = self.keys[self._current_key_index]
        return AsyncGroq(api_key=key)

    def _rotate_to_next_key(self) -> str:
        if not self.keys:
            raise ValueError("No Groq API keys available.")
        self._current_key_index = (self._current_key_index + 1) % len(self.keys)
        new_key = self.keys[self._current_key_index]
        logger.warning("Groq key rate-limited or failed. Rotated to key index %d (%s...)", self._current_key_index, new_key[:8])
        return new_key

    def retrieve_product_context(self, user_message: str, selected_brands: Optional[List[str]] = None) -> str:
        """Retrieve relevant products, ingredients, usage instructions, and sources for RAG injection."""
        all_prods = self.repo.list_products()
        matched_prods = []

        query = user_message.lower()
        for p in all_prods:
            # Check brand affinity
            if selected_brands and p.brand_id not in selected_brands:
                continue

            # Textual matching against title, category, description, and key keywords
            score = 0
            if p.brand_id in query or p.brand_name.lower() in query:
                score += 2
            if p.category.lower() in query:
                score += 2
            if any(term in query for term in p.title.lower().split()):
                score += 3
            if any(term in query for term in ["hair", "skin", "gummies", "tonic", "serum", "millet", "dha", "routine", "vitamins"]):
                score += 1

            if score > 0 or len(matched_prods) < 2:
                detail = self.repo.get_product(p.id)
                if detail:
                    matched_prods.append(detail)
            if len(matched_prods) >= 3:
                break

        if not matched_prods:
            matched_prods = [self.repo.get_product(all_prods[0].id)]

        context_lines = ["--- VERIFIED MOSAIC CATALOGUE KNOWLEDGE ---"]
        for p in matched_prods:
            if not p:
                continue
            context_lines.append(f"\nProduct: {p.title} (Brand: {p.brand_name}, Category: {p.category})")
            context_lines.append(f"Description: {p.description}")
            context_lines.append(f"Directions & Usage: {p.usage_instructions}")
            context_lines.append(f"Precautions: {p.precautions}")
            if p.dosage_guide:
                context_lines.append(f"Recommended Dosage: {p.dosage_guide}")
            if p.ingredients:
                ing_str = ", ".join([f"{i.name} ({i.purpose})" for i in p.ingredients[:5]])
                context_lines.append(f"Key Actives: {ing_str}")
            if p.sources:
                src_str = "; ".join([f"{s.title}: {s.summary}" for s in p.sources])
                context_lines.append(f"Clinical Citations: {src_str}")
        context_lines.append("--- END VERIFIED KNOWLEDGE ---")

        return "\n".join(context_lines)

    async def generate_response(
        self,
        messages: List[Dict[str, str]],
        user_brands: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        """Generate response with automated fallback key rotation on error."""
        latest_user_message = ""
        for m in reversed(messages):
            if m.get("role") == "user":
                latest_user_message = m.get("content", "")
                break

        rag_context = self.retrieve_product_context(latest_user_message, user_brands)

        full_messages = [
            {"role": "system", "content": f"{SYSTEM_PROMPT_MOSI}\n\n{rag_context}"},
            *messages,
        ]

        attempts = 0
        max_attempts = max(1, len(self.keys))
        last_error = None

        while attempts < max_attempts:
            try:
                client = self._get_active_client()
                response = await client.chat.completions.create(
                    model=self.settings.GROQ_MODEL,
                    messages=full_messages,
                    temperature=0.35,
                    max_tokens=650,
                )
                answer = response.choices[0].message.content or ""
                return {
                    "role": "assistant",
                    "content": answer,
                    "model": self.settings.GROQ_MODEL,
                    "key_index_used": self._current_key_index,
                }
            except GroqError as err:
                last_error = err
                logger.warning("Groq call failed on key index %d: %s. Attempting fallback.", self._current_key_index, str(err))
                if len(self.keys) > 1:
                    self._rotate_to_next_key()
                attempts += 1
            except Exception as exc:
                last_error = exc
                attempts += 1

        raise RuntimeError(f"All GroqCloud API keys exhausted. Last error: {str(last_error)}")


_groq_rag_service: Optional[GroqRAGService] = None


def get_groq_ai_service() -> GroqRAGService:
    global _groq_rag_service
    if _groq_rag_service is None:
        from app.repositories.core import get_repository
        _groq_rag_service = GroqRAGService(get_repository())
    return _groq_rag_service
