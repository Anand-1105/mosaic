"""Unit and integration tests for Phase 2 FastAPI endpoints."""

from uuid import UUID

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

# Helper headers for test user 1 (signed with SUPABASE_JWT_SECRET)
USER_1_HEADERS = {"Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMTExMTExMS0xMTExLTExMTEtMTExMS0xMTExMTExMTExMTEiLCJlbWFpbCI6InVzZXIxQG1vc2FpYy5jb20iLCJyb2xlIjoiYXV0aGVudGljYXRlZCIsImV4cCI6MTgyNzQ5OTQ4NX0.0O06FxCFhwRzqVpqHjzvCWq-jmP4DLAqlRwRvl-MLwU"}
# Test user 2 (for cross-user isolation checks)
USER_2_HEADERS = {"Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIyMjIyMjIyMi0yMjIyLTIyMjItMjIyMi0yMjIyMjIyMjIyMjIiLCJlbWFpbCI6InVzZXIyQG1vc2FpYy5jb20iLCJyb2xlIjoiYXV0aGVudGljYXRlZCIsImV4cCI6MTgyNzQ5OTQ4NX0.dUw47-G2_pimSmr8d920wuQ0NdEvytY-qZjBVBiuvls"}


def test_list_brands() -> None:
    res = client.get("/api/v1/brands")
    assert res.status_code == 200
    brands = res.json()
    assert len(brands) == 3
    brand_ids = {b["id"] for b in brands}
    assert brand_ids == {"man_matters", "be_bodywise", "little_joys"}
    little_joys = next(b for b in brands if b["id"] == "little_joys")
    assert little_joys["requires_guardian_consent"] is True


def test_list_and_filter_products() -> None:
    res = client.get("/api/v1/products", headers=USER_1_HEADERS)
    assert res.status_code == 200
    all_prods = res.json()
    assert len(all_prods) >= 6

    # Filter by brand
    res_mm = client.get("/api/v1/products?brand_id=man_matters", headers=USER_1_HEADERS)
    assert res_mm.status_code == 200
    assert all(p["brand_id"] == "man_matters" for p in res_mm.json())

    # Search by keyword
    res_search = client.get("/api/v1/products?search=Redensyl", headers=USER_1_HEADERS)
    assert res_search.status_code == 200
    items = res_search.json()
    assert len(items) >= 1
    assert "Redensyl" in items[0]["title"]


def test_product_details_and_verified_sources() -> None:
    tonic_id = "a1b2c3d4-0001-4000-8000-000000000001"
    res = client.get(f"/api/v1/products/{tonic_id}", headers=USER_1_HEADERS)
    assert res.status_code == 200
    p = res.json()
    assert p["title"] == "Advanced Hair Tonic with 3% Redensyl & Procapil"
    assert len(p["ingredients"]) >= 3
    assert len(p["sources"]) >= 1
    assert "clinical_study" in p["sources"][0]["source_type"]


def test_toggle_save_product() -> None:
    tonic_id = "a1b2c3d4-0001-4000-8000-000000000001"
    # User 1 saves product
    res = client.post(f"/api/v1/products/{tonic_id}/save", headers=USER_1_HEADERS)
    assert res.status_code == 200
    assert res.json()["is_saved"] is True

    # User 1 product list shows saved_only
    res_saved = client.get("/api/v1/products?saved_only=true", headers=USER_1_HEADERS)
    assert any(p["id"] == tonic_id for p in res_saved.json())

    # User 2 does not have it saved (user isolation)
    res_u2 = client.get("/api/v1/products?saved_only=true", headers=USER_2_HEADERS)
    assert not any(p["id"] == tonic_id for p in res_u2.json())


def test_profile_update_and_theme_sync() -> None:
    res = client.get("/api/v1/profiles/me", headers=USER_1_HEADERS)
    assert res.status_code == 200
    assert res.json()["theme_preference"] == "warmth"

    # Update theme to midnight and set wellness concerns
    res_update = client.put(
        "/api/v1/profiles/me",
        headers=USER_1_HEADERS,
        json={"theme_preference": "midnight", "wellness_concerns": ["Hair Care", "Sleep & Calm"]},
    )
    assert res_update.status_code == 200
    data = res_update.json()
    assert data["theme_preference"] == "midnight"
    assert "Sleep & Calm" in data["wellness_concerns"]


def test_routine_crud_and_cross_user_isolation() -> None:
    # 1. User 1 creates a routine
    create_payload = {
        "title": "Morning Vitality",
        "category": "morning",
        "scheduled_time": "08:30:00",
        "scheduled_days": [1, 2, 3, 4, 5],
        "items": [
            {
                "product_id": "a1b2c3d4-0001-4000-8000-000000000002",
                "custom_instructions": "Take after breakfast with water",
                "dosage": "1 tablet",
            }
        ],
    }
    res = client.post("/api/v1/routines", headers=USER_1_HEADERS, json=create_payload)
    assert res.status_code == 201
    routine = res.json()
    routine_id = routine["id"]
    assert routine["title"] == "Morning Vitality"
    assert len(routine["items"]) == 1

    # 2. User 1 can view it
    res_get = client.get(f"/api/v1/routines/{routine_id}", headers=USER_1_HEADERS)
    assert res_get.status_code == 200

    # 3. User 2 CANNOT access User 1's routine (404/unauthorized ownership isolation)
    res_u2 = client.get(f"/api/v1/routines/{routine_id}", headers=USER_2_HEADERS)
    assert res_u2.status_code == 404

    # 4. User 1 logs routine completion today
    res_log = client.post(
        "/api/v1/routines/logs",
        headers=USER_1_HEADERS,
        json={"routine_id": routine_id, "status": "completed"},
    )
    assert res_log.status_code == 200
    assert res_log.json()["status"] == "completed"

    # 5. Routine summary shows completion and streak
    res_summary = client.get("/api/v1/routines/summary", headers=USER_1_HEADERS)
    assert res_summary.status_code == 200
    summary = res_summary.json()
    assert summary["active_routines_count"] >= 1
    assert summary["current_streak_days"] >= 1

    # 6. User 1 updates routine
    res_put = client.put(
        f"/api/v1/routines/{routine_id}",
        headers=USER_1_HEADERS,
        json={"title": "Morning Ritual Updated"},
    )
    assert res_put.status_code == 200
    assert res_put.json()["title"] == "Morning Ritual Updated"

    # 7. User 1 deletes routine
    res_del = client.delete(f"/api/v1/routines/{routine_id}", headers=USER_1_HEADERS)
    assert res_del.status_code == 204
