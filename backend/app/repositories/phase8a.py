"""Repository for Phase 8A: Universal Product Scan History (Supabase RLS + dev-only fallback)."""

from datetime import datetime, timezone
from typing import Dict, List, Optional
from uuid import UUID, uuid4

from app.core.config import get_settings
from app.integrations.supabase import get_supabase_client
from app.repositories.core import get_repository as get_core_repo
from app.schemas.phase2 import UserContext
from app.schemas.phase8a import SaveScanRequest, ScanHistoryItem, ScanHistoryListResponse


class ScanHistoryRepository:
    """Stores and deletes per-user saved product scan analyses with strict user isolation."""

    def __init__(self) -> None:
        self.settings = get_settings()
        self._memory_scans: Dict[UUID, List[dict]] = {}

    def save_scan(self, user: UserContext, payload: SaveScanRequest) -> ScanHistoryItem:
        now = datetime.now(timezone.utc)
        scan_id = uuid4()
        report = payload.report
        ident = report.identification

        ev_refs = [
            {
                "ingredient": ing.name,
                "evidence_level": ing.evidence_level,
                "provenance": ing.evidence_provenance,
                "evidence_url": ing.evidence_url,
            }
            for ing in report.ingredient_breakdown
        ]

        record_dict = {
            "id": str(scan_id),
            "user_id": str(user.user_id),
            "product_name": ident.product_name,
            "brand_name": ident.brand,
            "category": ident.category,
            "subcategory": ident.subcategory,
            "extracted_ocr_text": payload.extracted_ocr_text,
            "corrected_user_text": payload.corrected_user_text,
            "classification": report.ai_inferred_classifications,
            "analysis_result": report.model_dump(mode="json"),
            "evidence_references": ev_refs,
            "compatibility_result": report.compatibility.model_dump(mode="json"),
            "image_count": payload.image_count,
            "scan_timestamp": now.isoformat(),
        }

        client = get_supabase_client()
        if client:
            try:
                get_core_repo().get_or_create_profile(user)
                res = client.table("scan_history").insert(record_dict).execute()
                if res.data:
                    return ScanHistoryItem(**res.data[0])
            except Exception:
                if self.settings.is_production:
                    raise

        # Dev/test synthetic-user fallback (never represented as live production persistence)
        mem_rec = {
            **record_dict,
            "id": scan_id,
            "user_id": user.user_id,
            "scan_timestamp": now,
        }
        self._memory_scans.setdefault(user.user_id, []).insert(0, mem_rec)
        return ScanHistoryItem(**mem_rec)

    def list_scans(self, user: UserContext, limit: int = 30) -> ScanHistoryListResponse:
        client = get_supabase_client()
        if client:
            try:
                res = (
                    client.table("scan_history")
                    .select("*")
                    .eq("user_id", str(user.user_id))
                    .order("scan_timestamp", desc=True)
                    .limit(limit)
                    .execute()
                )
                if res.data:
                    items = [ScanHistoryItem(**row) for row in res.data]
                    return ScanHistoryListResponse(items=items, total=len(items))
            except Exception:
                if self.settings.is_production:
                    raise

        local_items = [
            ScanHistoryItem(**row)
            for row in self._memory_scans.get(user.user_id, [])[:limit]
        ]
        return ScanHistoryListResponse(items=local_items, total=len(local_items))

    def delete_scan(self, scan_id: UUID, user: UserContext) -> bool:
        deleted_remote = False
        client = get_supabase_client()
        if client:
            try:
                res = (
                    client.table("scan_history")
                    .delete()
                    .eq("id", str(scan_id))
                    .eq("user_id", str(user.user_id))
                    .execute()
                )
                if res.data:
                    deleted_remote = True
            except Exception:
                if self.settings.is_production:
                    raise

        user_list = self._memory_scans.get(user.user_id, [])
        before = len(user_list)
        self._memory_scans[user.user_id] = [item for item in user_list if item["id"] != scan_id]
        deleted_local = len(self._memory_scans[user.user_id]) < before
        return deleted_remote or deleted_local


_scan_history_repo = ScanHistoryRepository()


def get_scan_history_repository() -> ScanHistoryRepository:
    return _scan_history_repo
