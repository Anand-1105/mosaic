"""Integration and unit tests for Phase 5: Personalisation, Adaptive Assessment, and Recommendations."""

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

USER_1_HEADERS = {
    "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMTExMTExMS0xMTExLTExMTEtMTExMS0xMTExMTExMTExMTEiLCJlbWFpbCI6InVzZXIxQG1vc2FpYy5jb20iLCJyb2xlIjoiYXV0aGVudGljYXRlZCIsImV4cCI6MTgyNzQ5OTQ4NX0.0O06FxCFhwRzqVpqHjzvCWq-jmP4DLAqlRwRvl-MLwU"
}
USER_2_HEADERS = {
    "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIyMjIyMjIyMi0yMjIyLTIyMjItMjIyMi0yMjIyMjIyMjIyMjIiLCJlbWFpbCI6InVzZXIyQG1vc2FpYy5jb20iLCJyb2xlIjoiYXV0aGVudGljYXRlZCIsImV4cCI6MTgyNzQ5OTQ4NX0.dUw47-G2_pimSmr8d920wuQ0NdEvytY-qZjBVBiuvls"
}


def test_wellness_profile_get_update_and_isolation() -> None:
    # 1. User 1 updates wellness profile
    update_data = {
        "shopping_for": "myself",
        "selected_categories": ["Skin and bodycare", "Hair and scalp care"],
        "stated_concerns": ["Acne and breakouts", "Hair fall"],
        "characteristics": {"skin_type": "combination"},
    }
    put_res = client.put("/api/v1/personalisation/profile", headers=USER_1_HEADERS, json=update_data)
    assert put_res.status_code == 200
    res_data = put_res.json()
    assert res_data["selected_categories"] == update_data["selected_categories"]
    assert res_data["stated_concerns"] == update_data["stated_concerns"]

    # 2. User 2 fetches own profile (isolation test)
    user2_res = client.get("/api/v1/personalisation/profile", headers=USER_2_HEADERS)
    assert user2_res.status_code == 200
    assert user2_res.json()["selected_categories"] != update_data["selected_categories"]


def test_conversational_assessment_flow_and_classification() -> None:
    # 1. Fetch initial question for skincare
    init_res = client.get("/api/v1/personalisation/assessment/initial?domain=skincare", headers=USER_1_HEADERS)
    assert init_res.status_code == 200
    q1 = init_res.json()
    assert q1["question_key"] == "skin_feeling_after_wash"
    assert len(q1["options"]) >= 4

    # 2. Submit "tight_dry"
    ans1 = {
        "domain": "skincare",
        "question_key": "skin_feeling_after_wash",
        "selected_option_keys": ["tight_dry"],
    }
    res1 = client.post("/api/v1/personalisation/assessment/answer", headers=USER_1_HEADERS, json=ans1)
    assert res1.status_code == 200
    step2 = res1.json()
    assert step2["is_completed"] is False
    assert step2["next_question"]["question_key"] == "skin_flaking_frequency"

    # 3. Submit "flaking_frequent"
    ans2 = {
        "domain": "skincare",
        "question_key": "skin_flaking_frequency",
        "selected_option_keys": ["flaking_frequent"],
    }
    res2 = client.post("/api/v1/personalisation/assessment/answer", headers=USER_1_HEADERS, json=ans2)
    assert res2.status_code == 200
    step3 = res2.json()
    assert step3["is_completed"] is False
    assert step3["next_question"]["question_key"] == "skin_sensitivity_check"

    # 4. Submit sensitivity answer to complete assessment
    ans3 = {
        "domain": "skincare",
        "question_key": "skin_sensitivity_check",
        "selected_option_keys": ["reacts_stinging_redness"],
    }
    res3 = client.post("/api/v1/personalisation/assessment/answer", headers=USER_1_HEADERS, json=ans3)
    assert res3.status_code == 200
    final_step = res3.json()
    assert final_step["is_completed"] is True
    assert final_step["provisional_classification"]["type_key"] == "dry"
    assert final_step["provisional_classification"]["is_sensitive"] is True
    assert "Based on your answers, Mosi identified" in final_step["mosi_explanation"]


def test_grounded_recommendations_and_feedback() -> None:
    # Set up user profile with skincare & haircare concerns
    profile_data = {
        "selected_categories": ["Skin and bodycare", "Hair and scalp care"],
        "stated_concerns": ["Acne and breakouts", "Hair thinning"],
        "user_confirmed_classifications": {"skin_type": "oily"},
    }
    client.put("/api/v1/personalisation/profile", headers=USER_1_HEADERS, json=profile_data)

    # Fetch recommendations
    rec_res = client.get("/api/v1/personalisation/recommendations", headers=USER_1_HEADERS)
    assert rec_res.status_code == 200
    data = rec_res.json()
    assert len(data["items"]) > 0

    # Verify grounding on verified products
    item = data["items"][0]
    assert "product_id" in item
    assert "why_recommended" in item
    assert len(item["key_ingredients"]) > 0
    assert len(item["source_citations"]) > 0

    # Submit feedback
    feedback_payload = {"feedback": "saved"}
    fb_res = client.post(
        f"/api/v1/personalisation/recommendations/{item['product_id']}/feedback",
        headers=USER_1_HEADERS,
        json=feedback_payload,
    )
    assert fb_res.status_code == 200
    assert fb_res.json()["status"] == "recorded"
