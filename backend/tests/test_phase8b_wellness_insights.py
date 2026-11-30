"""Tests for Workstream 5: Wellness Insights (Phase 8B)."""

from uuid import uuid4

from fastapi.testclient import TestClient

from app.main import app
from app.repositories.core import get_repository as get_core_repo
from app.repositories.phase4 import get_phase4_repository
from app.schemas.phase2 import RoutineCreate, UserContext

client = TestClient(app)

USER_INSIGHTS_HEADERS = {
    "X-User-Id": "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
    "X-User-Email": "insights_user@mosaic.com",
    "X-User-Role": "authenticated",
}


def test_weekly_wellness_summary_endpoint():
    user = UserContext(user_id=uuid4(), email="insights_user@mosaic.com")
    core_repo = get_core_repo()
    phase4_repo = get_phase4_repository()

    # Create active routine
    core_repo.create_routine(
        user=user,
        payload=RoutineCreate(
            title="Daily Morning Rhythm",
            category="morning",
            is_active=True,
            items=[],
        ),
    )

    res = client.get("/api/v1/intelligence/summary/weekly", headers=USER_INSIGHTS_HEADERS)
    assert res.status_code == 200
    data = res.json()

    assert "consistency_rate_pct" in data
    assert "current_streak_days" in data
    assert len(data["daily_history"]) == 7
    assert len(data["domain_coverage"]) == 3
    assert len(data["insights"]) >= 1
    assert "non_causal_disclaimer" in data
    assert "does not represent clinical evaluation" in data["non_causal_disclaimer"]
