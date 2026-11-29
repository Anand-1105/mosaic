"""Integration and unit tests for Phase 6: Advanced AI, Routine Builder, Compatibility & Discovery."""

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

USER_1_HEADERS = {
    "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMTExMTExMS0xMTExLTExMTEtMTExMS0xMTExMTExMTExMTEiLCJlbWFpbCI6InVzZXIxQG1vc2FpYy5jb20iLCJyb2xlIjoiYXV0aGVudGljYXRlZCIsImV4cCI6MTgyNzQ5OTQ4NX0.0O06FxCFhwRzqVpqHjzvCWq-jmP4DLAqlRwRvl-MLwU"
}


def test_context_aware_chat_uses_user_signals() -> None:
    # 1. Update user profile to have oily skin and hair fall concern
    client.put(
        "/api/v1/personalisation/profile",
        headers=USER_1_HEADERS,
        json={
            "stated_concerns": ["Excess oil", "Hair fall"],
            "characteristics": {"skin_type": "oily"},
        },
    )

    # 2. Chat with Mosi
    payload = {
        "messages": [
            {"role": "user", "content": "What active ingredients should I look for given my skin and hair?"}
        ],
        "include_profile_context": True,
        "include_routines_context": True,
    }
    res = client.post("/api/v1/intelligence/chat", headers=USER_1_HEADERS, json=payload)
    assert res.status_code == 200
    data = res.json()
    assert data["role"] == "assistant"
    assert len(data["content"]) > 10
    assert "skin_type" in data["context_signals"]
    assert data["context_signals"]["skin_type"] == "oily"
    assert len(data["suggested_actions"]) > 0


def test_intelligent_routine_builder_and_save() -> None:
    # 1. Request routine generation for morning
    build_req = {
        "goal": "Build me a minimal morning routine for skin and hair",
        "category": "morning",
        "complexity": "minimal",
        "target_domains": ["skincare", "haircare"],
        "use_saved_products": False,
    }
    plan_res = client.post("/api/v1/intelligence/routine/build", headers=USER_1_HEADERS, json=build_req)
    assert plan_res.status_code == 200
    plan = plan_res.json()
    assert "Morning" in plan["title"]
    assert plan["category"] == "morning"
    assert len(plan["steps"]) >= 1
    assert len(plan["steps"]) <= 2  # minimal complexity
    first_step = plan["steps"][0]
    assert first_step["order_index"] == 1
    assert "why_included" in first_step

    # 2. Save the built routine directly into user routines
    save_res = client.post("/api/v1/intelligence/routine/save", headers=USER_1_HEADERS, json=plan)
    assert save_res.status_code == 201
    created_routine = save_res.json()
    assert created_routine["title"] == plan["title"]
    assert len(created_routine["items"]) == len(plan["steps"])


def test_product_compatibility_analysis() -> None:
    # Fetch 2 products: Niacinamide serum & Redensyl hair tonic
    prods = client.get("/api/v1/products", headers=USER_1_HEADERS).json()
    assert len(prods) >= 2
    pid1 = prods[0]["id"]
    pid2 = prods[1]["id"]

    compat_req = {
        "product_ids": [pid1, pid2],
        "routine_time": "same_routine",
    }
    res = client.post("/api/v1/intelligence/compatibility/check", headers=USER_1_HEADERS, json=compat_req)
    assert res.status_code == 200
    data = res.json()
    assert "is_compatible" in data
    assert "summary" in data
    assert "usage_guidance" in data


def test_conversational_product_discovery() -> None:
    query_req = {
        "query": "Find me something with Niacinamide for skin breakouts",
        "max_results": 3,
    }
    res = client.post("/api/v1/intelligence/discover/conversational", headers=USER_1_HEADERS, json=query_req)
    assert res.status_code == 200
    data = res.json()
    assert data["total_matches"] >= 1
    first_match = data["items"][0]
    assert "product_id" in first_match
    assert "title" in first_match
    assert "match_rationale" in first_match
