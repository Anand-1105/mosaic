"""Integration and unit tests for Phase 4 endpoints: Gallery, Streaks, Notifications."""

import io
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

USER_1_HEADERS = {
    "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMTExMTExMS0xMTExLTExMTEtMTExMS0xMTExMTExMTExMTEiLCJlbWFpbCI6InVzZXIxQG1vc2FpYy5jb20iLCJyb2xlIjoiYXV0aGVudGljYXRlZCIsImV4cCI6MTgyNzQ5OTQ4NX0.0O06FxCFhwRzqVpqHjzvCWq-jmP4DLAqlRwRvl-MLwU"
}
USER_2_HEADERS = {
    "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIyMjIyMjIyMi0yMjIyLTIyMjItMjIyMi0yMjIyMjIyMjIyMjIiLCJlbWFpbCI6InVzZXIyQG1vc2FpYy5jb20iLCJyb2xlIjoiYXV0aGVudGljYXRlZCIsImV4cCI6MTgyNzQ5OTQ4NX0.dUw47-G2_pimSmr8d920wuQ0NdEvytY-qZjBVBiuvls"
}


# Minimal valid 1x1 JPEG image bytes
VALID_JPEG_BYTES = (
    b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x01\x00H\x00H\x00\x00"
    b"\xff\xdb\x00C\x00\x08\x06\x06\x07\x06\x05\x08\x07\x07\x07\t\t"
    b"\x08\n\x0c\x14\r\x0c\x0b\x0b\x0c\x19\x12\x13\x0f\x14\x1d\x1a"
    b"\x1f\x1e\x1d\x1a\x1c\x1c $.' \",#\x1c\x1c(7),01444\x1f'9=82<.342"
    b"\xff\xc0\x00\x0b\x08\x00\x01\x00\x01\x01\x01\x11\x00"
    b"\xff\xc4\x00\x1f\x00\x00\x01\x05\x01\x01\x01\x01\x01\x01\x00\x00"
    b"\x00\x00\x00\x00\x00\x00\x01\x02\x03\x04\x05\x06\x07\x08\t\n\x0b"
    b"\xff\xda\x00\x08\x01\x01\x00\x00?\x00\xbf\x00\xff\xd9"
)


def test_gallery_upload_isolation_and_delete() -> None:
    # 1. User 1 uploads a progress photo
    dummy_image = io.BytesIO(VALID_JPEG_BYTES)
    upload_res = client.post(
        "/api/v1/gallery/upload",
        headers=USER_1_HEADERS,
        files={"file": ("progress.jpg", dummy_image, "image/jpeg")},
        data={"category": "skin", "caption": "Day 1 baseline skin texture", "notes": "Mild dryness"},
    )
    assert upload_res.status_code == 201
    photo_data = upload_res.json()
    photo_id = photo_data["id"]
    assert photo_data["category"] == "skin"
    assert "mosaic_progress" in photo_data["cloudinary_public_id"]
    assert ("https://res.cloudinary.com" in photo_data["secure_url"]) or ("/gallery/media/" in photo_data["secure_url"])

    # 2. User 1 can see photo in list
    list_res = client.get("/api/v1/gallery", headers=USER_1_HEADERS)
    assert list_res.status_code == 200
    assert any(p["id"] == photo_id for p in list_res.json()["items"])

    # 3. User 2 CANNOT see User 1's photo (Cross-user isolation)
    user2_list = client.get("/api/v1/gallery", headers=USER_2_HEADERS)
    assert user2_list.status_code == 200
    assert all(p["id"] != photo_id for p in user2_list.json()["items"])

    # 4. User 2 CANNOT delete User 1's photo (Cross-user isolation)
    delete_res_user2 = client.delete(f"/api/v1/gallery/{photo_id}", headers=USER_2_HEADERS)
    assert delete_res_user2.status_code == 404

    # 5. User 1 successfully deletes own photo
    delete_res = client.delete(f"/api/v1/gallery/{photo_id}", headers=USER_1_HEADERS)
    assert delete_res.status_code == 204

    # 6. Photo no longer in User 1's list
    list_res_after = client.get("/api/v1/gallery", headers=USER_1_HEADERS)
    assert all(p["id"] != photo_id for p in list_res_after.json()["items"])


def test_streak_summary_and_milestone_check() -> None:
    # Check streak summary
    res = client.get("/api/v1/streaks/summary", headers=USER_1_HEADERS)
    assert res.status_code == 200
    summary = res.json()
    assert "current_streak" in summary
    assert "longest_streak" in summary
    assert len(summary["milestones"]) == 5
    milestone_keys = [m["key"] for m in summary["milestones"]]
    assert "streak_3" in milestone_keys
    assert "streak_10" in milestone_keys

    # Check milestone unlock endpoint (idempotent)
    check_res = client.post("/api/v1/streaks/check-milestone", headers=USER_1_HEADERS)
    assert check_res.status_code == 200
    assert "newly_unlocked" in check_res.json()
    assert "trigger_mosi_celebration" in check_res.json()


def test_push_device_registration_and_preferences() -> None:
    # 1. Register push device
    reg_payload = {
        "expo_push_token": "ExponentPushToken[mock-device-token-12345]",
        "device_name": "Test Pixel 8",
        "platform": "android",
    }
    reg_res = client.post("/api/v1/notifications/devices", headers=USER_1_HEADERS, json=reg_payload)
    assert reg_res.status_code == 201
    device_data = reg_res.json()
    assert device_data["expo_push_token"] == reg_payload["expo_push_token"]
    assert device_data["is_active"] is True

    # 2. Get notification preferences
    pref_res = client.get("/api/v1/notifications/preferences", headers=USER_1_HEADERS)
    assert pref_res.status_code == 200
    pref_data = pref_res.json()
    assert pref_data["reminders_enabled"] is True
    assert pref_data["quiet_hours_enabled"] is True

    # 3. Update notification preferences
    update_payload = {
        "morning_reminder_time": "07:30:00",
        "quiet_hours_start": "23:00:00",
    }
    update_res = client.put("/api/v1/notifications/preferences", headers=USER_1_HEADERS, json=update_payload)
    assert update_res.status_code == 200
    assert update_res.json()["morning_reminder_time"] == "07:30:00"
    assert update_res.json()["quiet_hours_start"] == "23:00:00"

    # 4. Deactivate device
    del_res = client.delete(
        f"/api/v1/notifications/devices/{reg_payload['expo_push_token']}",
        headers=USER_1_HEADERS,
    )
    assert del_res.status_code == 204
