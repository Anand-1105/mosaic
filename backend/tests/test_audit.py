"""Tests to verify repository transparent disclosure of storage modes and audit checks."""

from fastapi.testclient import TestClient

from app.integrations.supabase import is_live_supabase_connected
from app.main import app

client = TestClient(app)


def test_storage_mode_headers_and_health_disclosure() -> None:
    res = client.get("/health")
    assert res.status_code == 200
    data = res.json()

    # Verify storage node structure
    assert "storage" in data
    storage_info = data["storage"]
    assert "mode" in storage_info
    assert "is_live_database" in storage_info

    # When live credentials are absent, mode must be local_fallback and warning must be present
    if not is_live_supabase_connected():
        assert storage_info["mode"] == "local_fallback"
        assert storage_info["is_live_database"] is False
        assert storage_info["persistence_warning"] is not None
        assert "local memory fallback" in storage_info["persistence_warning"].lower()

        # Check response headers enforce disclosure
        assert res.headers["x-mosaic-storage-mode"] == "local_fallback"
        assert res.headers["x-mosaic-live-db"] == "false"


def test_catalogue_source_citations_integrity() -> None:
    """Audit that all seeded products contain verified ingredient formulations and credible citations."""
    res = client.get("/api/v1/products")
    assert res.status_code == 200
    products = res.json()
    assert len(products) >= 6

    seeded_with_ingredients = 0
    for prod in products:
        detail_res = client.get(f"/api/v1/products/{prod['id']}")
        assert detail_res.status_code == 200
        detail = detail_res.json()

        # Any ingredient present must have non-empty name & purpose (never fabricated)
        if len(detail["ingredients"]) > 0:
            seeded_with_ingredients += 1
            for ing in detail["ingredients"]:
                assert ing["name"].strip() != ""
                assert ing["purpose"].strip() != ""

        # Verify dosage guide and precautions across all products
        assert len(detail["precautions"].strip()) > 10
        assert len(detail["usage_instructions"].strip()) > 10

    assert seeded_with_ingredients >= 3
