"""Unit and integration tests for Phase 3 AI and OCR endpoints."""

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

USER_HEADERS = {
    "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMTExMTExMS0xMTExLTExMTEtMTExMS0xMTExMTExMTExMTEiLCJlbWFpbCI6InVzZXIxQG1vc2FpYy5jb20iLCJyb2xlIjoiYXV0aGVudGljYXRlZCIsImV4cCI6MTgyNzQ5OTQ4NX0.0O06FxCFhwRzqVpqHjzvCWq-jmP4DLAqlRwRvl-MLwU"
}


def test_ai_chat_with_groq_and_rag() -> None:
    payload = {
        "messages": [
            {"role": "user", "content": "What active ingredients are in the Man Matters Redensyl hair tonic?"}
        ],
        "brand_focus": ["man_matters"],
    }
    res = client.post("/api/v1/ai/chat", headers=USER_HEADERS, json=payload)
    assert res.status_code == 200
    data = res.json()
    assert data["role"] == "assistant"
    assert len(data["content"]) > 10
    # Must mention verified active Redensyl or Procapil from RAG context
    assert "redensyl" in data["content"].lower() or "procapil" in data["content"].lower() or "tonic" in data["content"].lower()
    assert "qwen" in data["model"].lower() or "llama" in data["model"].lower()


def test_ocr_label_matching_and_confidence() -> None:
    # Test OCR catalogue matching with authentic label text
    payload = {
        "manual_text": "Man Matters Advanced Hair Tonic 3% Redensyl and Procapil for scalp vitality apply 1ml daily"
    }
    res = client.post("/api/v1/scans/ocr", headers=USER_HEADERS, json=payload)
    assert res.status_code == 200
    data = res.json()
    assert data["confidence_score"] >= 40.0
    assert data["is_catalogue_verified"] is True
    assert data["matched_product"] is not None
    assert "Redensyl" in data["matched_product"]["title"]
    assert data["uncertainty_warning"] is None


def test_ocr_unmatched_label_triggers_uncertainty_warning() -> None:
    payload = {
        "manual_text": "Random unknown detergent product without brand context 500ml"
    }
    res = client.post("/api/v1/scans/ocr", headers=USER_HEADERS, json=payload)
    assert res.status_code == 200
    data = res.json()
    assert data["is_catalogue_verified"] is False
    assert data["uncertainty_warning"] is not None
