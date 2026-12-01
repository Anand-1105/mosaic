"""Repository for Phase 4: Progress Photos, Streaks & Milestones, Push Devices, Preferences."""

from datetime import date, datetime, time, timezone
from pathlib import Path
from typing import Dict, List, Optional, Tuple
from uuid import UUID, uuid4

from app.core.config import get_settings
from app.integrations.supabase import get_supabase_client
from app.repositories.core import get_repository as get_core_repo
from app.services.cloudinary import (
    SUPABASE_PREFIX,
    generate_signed_progress_url,
    is_cloudinary_configured,
)
from app.services.notifications import user_local_today
from app.schemas.phase2 import UserContext
from app.schemas.phase4 import (
    MilestoneBadge,
    MilestoneCheckResponse,
    NotificationPreferencesResponse,
    NotificationPreferencesUpdate,
    ProgressPhotoCreate,
    ProgressPhotoListResponse,
    ProgressPhotoResponse,
    PushDeviceRegister,
    PushDeviceResponse,
    StreakSummaryResponse,
)

MILESTONE_DEFINITIONS = [
    {"key": "streak_3", "title": "Consistency Spark", "target_days": 3},
    {"key": "streak_7", "title": "7-Day Foundation", "target_days": 7},
    {"key": "streak_10", "title": "10-Day Momentum", "target_days": 10},
    {"key": "streak_30", "title": "30-Day Transformation", "target_days": 30},
    {"key": "streak_100", "title": "Century of Care", "target_days": 100},
]


class Phase4Repository:
    """Stores and retrieves Phase 4 data with remote Supabase routing and memory fallback."""

    def __init__(self) -> None:
        self.settings = get_settings()
        # In-memory stores for fallback
        self.progress_photos: Dict[UUID, List[dict]] = {}
        self.user_achievements: Dict[UUID, Dict[str, dict]] = {}
        self.push_devices: Dict[UUID, List[dict]] = {}
        self.notification_preferences: Dict[UUID, dict] = {}

    def _hydrate_photo_url(self, row: dict) -> ProgressPhotoResponse:
        data = dict(row)
        pub_id = data.get("cloudinary_public_id") or ""
        if pub_id and (pub_id.startswith(SUPABASE_PREFIX) or is_cloudinary_configured()):
            signed = generate_signed_progress_url(pub_id)
            if signed:
                data["secure_url"] = signed
        return ProgressPhotoResponse(**data)

    def _seed_local_photos_if_any(self, user_id: UUID) -> None:
        """Seed existing valid local progress photos from disk in development mode."""
        if self.settings.is_production:
            return
        if user_id in self.progress_photos and len(self.progress_photos[user_id]) > 0:
            return
        local_dir = Path("uploads/progress_photos") / str(user_id)
        if not local_dir.is_dir():
            return
        found: List[dict] = []
        for file in local_dir.glob("*.jpg"):
            if not file.is_file() or file.stat().st_size < 100:  # Skip corrupt/dummy files < 100 bytes
                continue
            name_parts = file.stem.split("_", 1)
            cat = name_parts[0] if name_parts[0] in ("skin", "hair", "wellness", "overall") else "skin"
            stat = file.stat()
            taken_at = datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc)
            photo_id = uuid4()
            pub_id = f"mosaic_progress/{user_id}/{file.name}"
            sec_url = f"{self.settings.API_V1_PREFIX}/gallery/media/{user_id}/{file.name}"
            found.append({
                "id": photo_id,
                "user_id": user_id,
                "cloudinary_public_id": pub_id,
                "secure_url": sec_url,
                "caption": f"Progress photo ({cat})",
                "category": cat,
                "notes": None,
                "taken_at": taken_at,
                "created_at": taken_at,
                "updated_at": taken_at,
            })
        if found:
            self.progress_photos[user_id] = sorted(found, key=lambda x: x["taken_at"], reverse=True)

    # --- Progress Photos ---
    def list_photos(self, user: UserContext, category: Optional[str] = None) -> ProgressPhotoListResponse:
        client = get_supabase_client()
        if client:
            try:
                query = client.table("progress_photos").select("*").eq("user_id", str(user.user_id))
                if category:
                    query = query.eq("category", category)
                res = query.order("taken_at", desc=True).execute()
                if res.data is not None and (len(res.data) > 0 or self.settings.is_production):
                    items = [self._hydrate_photo_url(row) for row in res.data]
                    return ProgressPhotoListResponse(items=items, total=len(items))
            except Exception:
                if self.settings.is_production:
                    raise

        self._seed_local_photos_if_any(user.user_id)
        user_photos = self.progress_photos.get(user.user_id, [])
        if category:
            filtered = [p for p in user_photos if p["category"] == category]
        else:
            filtered = list(user_photos)
        filtered.sort(key=lambda x: x["taken_at"], reverse=True)
        items = [self._hydrate_photo_url(p) for p in filtered]
        return ProgressPhotoListResponse(items=items, total=len(items))

    def create_photo(
        self,
        user: UserContext,
        public_id: str,
        secure_url: str,
        caption: Optional[str] = None,
        category: str = "skin",
        notes: Optional[str] = None,
    ) -> ProgressPhotoResponse:
        now = datetime.now(timezone.utc)
        photo_id = uuid4()
        record = {
            "id": photo_id,
            "user_id": user.user_id,
            "cloudinary_public_id": public_id,
            "secure_url": secure_url,
            "caption": caption,
            "category": category,
            "notes": notes,
            "taken_at": now,
            "created_at": now,
            "updated_at": now,
        }

        client = get_supabase_client()
        if client:
            try:
                get_core_repo().get_or_create_profile(user)
                db_payload = {
                    "id": str(photo_id),
                    "user_id": str(user.user_id),
                    "cloudinary_public_id": public_id,
                    "secure_url": secure_url,
                    "caption": caption,
                    "category": category,
                    "notes": notes,
                    "taken_at": now.isoformat(),
                }
                res = client.table("progress_photos").insert(db_payload).execute()
                if res.data:
                    return self._hydrate_photo_url(res.data[0])
            except Exception:
                if self.settings.is_production:
                    raise

        if user.user_id not in self.progress_photos:
            self.progress_photos[user.user_id] = []
        self.progress_photos[user.user_id].append(record)
        return self._hydrate_photo_url(record)

    def get_photo(self, photo_id: UUID, user: UserContext) -> Optional[ProgressPhotoResponse]:
        client = get_supabase_client()
        if client:
            try:
                res = client.table("progress_photos").select("*").eq("id", str(photo_id)).eq("user_id", str(user.user_id)).execute()
                if res.data:
                    return self._hydrate_photo_url(res.data[0])
            except Exception:
                if self.settings.is_production:
                    raise

        user_photos = self.progress_photos.get(user.user_id, [])
        for p in user_photos:
            if p["id"] == photo_id:
                return self._hydrate_photo_url(p)
        return None

    def delete_photo(self, photo_id: UUID, user: UserContext) -> bool:
        deleted_remote = False
        client = get_supabase_client()
        if client:
            try:
                res = client.table("progress_photos").delete().eq("id", str(photo_id)).eq("user_id", str(user.user_id)).execute()
                if res.data:
                    deleted_remote = True
            except Exception:
                if self.settings.is_production:
                    raise

        user_photos = self.progress_photos.get(user.user_id, [])
        initial_len = len(user_photos)
        self.progress_photos[user.user_id] = [p for p in user_photos if p["id"] != photo_id]
        deleted_local = len(self.progress_photos[user.user_id]) < initial_len
        return deleted_remote or deleted_local

    # --- Streaks and Milestones ---
    def calculate_streaks(self, user: UserContext) -> Tuple[int, int, int, Optional[str]]:
        """Calculate current streak, longest streak, total completed days, and last completion date in user's timezone."""
        core_repo = get_core_repo()
        completed_dates = core_repo.get_user_completed_dates(user)

        if not completed_dates:
            return 0, 0, 0, None

        total_completions = len(completed_dates)
        last_date = completed_dates[-1]

        # Calculate longest streak
        longest = 0
        curr_streak = 0
        prev_date: Optional[date] = None

        for d in completed_dates:
            if prev_date is None:
                curr_streak = 1
            elif (d - prev_date).days == 1:
                curr_streak += 1
            else:
                curr_streak = 1
            if curr_streak > longest:
                longest = curr_streak
            prev_date = d

        # Calculate current streak respecting user's local timezone boundary
        prefs = self.get_notification_preferences(user)
        today = user_local_today(prefs.timezone)
        completed_set = set(completed_dates)
        current = 0
        check = today if today in completed_set else date.fromordinal(today.toordinal() - 1)
        while check in completed_set:
            current += 1
            check = date.fromordinal(check.toordinal() - 1)

        return current, longest, total_completions, last_date.isoformat()

    def get_streak_summary(self, user: UserContext) -> StreakSummaryResponse:
        current, longest, total, last_date = self.calculate_streaks(user)
        core_repo = get_core_repo()
        routines = core_repo.list_routines(user)
        active_count = len([r for r in routines if r.is_active])

        user_achievements = self.user_achievements.get(user.user_id, {})

        # Also query remote Supabase if available
        client = get_supabase_client()
        if client:
            try:
                res = client.table("user_achievements").select("*").eq("user_id", str(user.user_id)).execute()
                for ach in res.data:
                    user_achievements[ach["milestone_key"]] = ach
            except Exception:
                pass

        badges: List[MilestoneBadge] = []
        for defn in MILESTONE_DEFINITIONS:
            key = defn["key"]
            target = defn["target_days"]
            is_unlocked = current >= target or key in user_achievements
            ach_rec = user_achievements.get(key)
            unlocked_at = ach_rec.get("celebrated_at") if ach_rec else None

            badges.append(
                MilestoneBadge(
                    key=key,
                    title=defn["title"],
                    target_days=target,
                    unlocked=is_unlocked,
                    unlocked_at=unlocked_at,
                )
            )

        return StreakSummaryResponse(
            current_streak=current,
            longest_streak=longest,
            total_completions=total,
            last_completed_date=last_date,
            milestones=badges,
            active_routines_count=active_count,
        )

    def check_and_unlock_milestones(self, user: UserContext) -> MilestoneCheckResponse:
        current, _, _, _ = self.calculate_streaks(user)
        now = datetime.now(timezone.utc)

        if user.user_id not in self.user_achievements:
            self.user_achievements[user.user_id] = {}

        user_ach = self.user_achievements[user.user_id]
        newly_unlocked: List[MilestoneBadge] = []
        trigger_10day_celebration = False

        client = get_supabase_client()

        for defn in MILESTONE_DEFINITIONS:
            key = defn["key"]
            target = defn["target_days"]

            if current >= target and key not in user_ach:
                # Milestone reached and not yet claimed
                rec = {
                    "id": uuid4(),
                    "user_id": user.user_id,
                    "milestone_key": key,
                    "streak_days": current,
                    "celebrated_at": now,
                    "created_at": now,
                }
                user_ach[key] = rec

                # Attempt remote insert into Supabase
                if client:
                    try:
                        client.table("user_achievements").upsert(
                            {
                                "user_id": str(user.user_id),
                                "milestone_key": key,
                                "streak_days": current,
                                "celebrated_at": now.isoformat(),
                            },
                            on_conflict="user_id, milestone_key"
                        ).execute()
                    except Exception:
                        pass

                badge = MilestoneBadge(
                    key=key,
                    title=defn["title"],
                    target_days=target,
                    unlocked=True,
                    unlocked_at=now,
                )
                newly_unlocked.append(badge)

                if key == "streak_10":
                    trigger_10day_celebration = True

        return MilestoneCheckResponse(
            newly_unlocked=newly_unlocked,
            trigger_mosi_celebration=trigger_10day_celebration,
            current_streak=current,
        )

    # --- Push Devices & Preferences ---
    def register_device(self, user: UserContext, payload: PushDeviceRegister) -> PushDeviceResponse:
        now = datetime.now(timezone.utc)
        client = get_supabase_client()

        if client:
            try:
                res = client.table("push_devices").upsert(
                    {
                        "user_id": str(user.user_id),
                        "expo_push_token": payload.expo_push_token,
                        "device_name": payload.device_name,
                        "platform": payload.platform,
                        "is_active": True,
                        "updated_at": now.isoformat(),
                    },
                    on_conflict="user_id, expo_push_token"
                ).execute()
                if res.data:
                    return PushDeviceResponse(**res.data[0])
            except Exception:
                pass

        if user.user_id not in self.push_devices:
            self.push_devices[user.user_id] = []

        devices = self.push_devices[user.user_id]
        existing = next((d for d in devices if d["expo_push_token"] == payload.expo_push_token), None)
        if existing:
            existing["device_name"] = payload.device_name
            existing["platform"] = payload.platform
            existing["is_active"] = True
            existing["updated_at"] = now
            return PushDeviceResponse(**existing)

        rec = {
            "id": uuid4(),
            "expo_push_token": payload.expo_push_token,
            "device_name": payload.device_name,
            "platform": payload.platform,
            "is_active": True,
            "updated_at": now,
        }
        devices.append(rec)
        return PushDeviceResponse(**rec)

    def deactivate_device(self, user: UserContext, token: str) -> bool:
        client = get_supabase_client()
        if client:
            try:
                client.table("push_devices").update({"is_active": False}).eq("user_id", str(user.user_id)).eq("expo_push_token", token).execute()
            except Exception:
                pass

        devices = self.push_devices.get(user.user_id, [])
        for d in devices:
            if d["expo_push_token"] == token:
                d["is_active"] = False
                return True
        return False

    def get_notification_preferences(self, user: UserContext) -> NotificationPreferencesResponse:
        client = get_supabase_client()
        if client:
            try:
                res = client.table("notification_preferences").select("*").eq("user_id", str(user.user_id)).execute()
                if res.data:
                    return NotificationPreferencesResponse(**res.data[0])
            except Exception:
                pass

        pref = self.notification_preferences.get(user.user_id)
        if not pref:
            now = datetime.now(timezone.utc)
            pref = {
                "user_id": user.user_id,
                "reminders_enabled": True,
                "morning_reminder_time": "08:00:00",
                "evening_reminder_time": "20:30:00",
                "quiet_hours_enabled": True,
                "quiet_hours_start": "22:00:00",
                "quiet_hours_end": "07:00:00",
                "timezone": "Asia/Kolkata",
                "updated_at": now,
            }
            self.notification_preferences[user.user_id] = pref

        return NotificationPreferencesResponse(**pref)

    def update_notification_preferences(
        self, user: UserContext, payload: NotificationPreferencesUpdate
    ) -> NotificationPreferencesResponse:
        current = self.get_notification_preferences(user).model_dump()
        now = datetime.now(timezone.utc)

        for k, v in payload.model_dump(exclude_unset=True).items():
            if v is not None:
                current[k] = v
        current["updated_at"] = now

        client = get_supabase_client()
        if client:
            try:
                db_data = dict(current)
                db_data["user_id"] = str(user.user_id)
                db_data["updated_at"] = now.isoformat()
                res = client.table("notification_preferences").upsert(
                    db_data, on_conflict="user_id"
                ).execute()
                if res.data:
                    return NotificationPreferencesResponse(**res.data[0])
            except Exception:
                pass

        self.notification_preferences[user.user_id] = current
        return NotificationPreferencesResponse(**current)


_phase4_repo = Phase4Repository()


def get_phase4_repository() -> Phase4Repository:
    return _phase4_repo
