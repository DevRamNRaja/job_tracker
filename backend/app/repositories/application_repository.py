import uuid
from datetime import date

from sqlalchemy import Select, delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import ApplicationStatus, JobApplication, StatusHistory

FOLLOW_UP_STATUSES = {
    ApplicationStatus.APPLIED,
    ApplicationStatus.INTERVIEW,
    ApplicationStatus.OFFER,
}

_SORT_COLUMNS = {
    "created_on": JobApplication.created_on,
    "last_updated_on": JobApplication.last_updated_on,
    "follow_up_date": JobApplication.follow_up_date,
}


def _contains_pattern(text: str) -> str:
    # Escape LIKE wildcards, so searching "100%" finds "100%" and not everything.
    escaped = text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


class ApplicationRepository:
    """Queries for job_applications and status_history.
    Every application query filters by user_id. Never commits."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def list_for_user(
        self,
        user_id: uuid.UUID,
        *,
        status: ApplicationStatus | None,
        search: str | None,
        sort: str,
        order: str,
        limit: int,
        offset: int,
    ) -> tuple[list[JobApplication], int]:
        conditions = [JobApplication.user_id == user_id]
        if status is not None:
            conditions.append(JobApplication.status == status)
        if search:
            pattern = _contains_pattern(search)
            conditions.append(
                or_(
                    JobApplication.company.ilike(pattern, escape="\\"),
                    JobApplication.job_title.ilike(pattern, escape="\\"),
                )
            )

        total_stmt = select(func.count()).select_from(JobApplication).where(*conditions)
        total = await self.session.scalar(total_stmt) or 0

        column = _SORT_COLUMNS[sort]
        ordering = column.asc() if order == "asc" else column.desc()
        stmt = (
            select(JobApplication)
            .where(*conditions)
            # Empty follow-up dates always last; job_id makes paging stable
            # when two rows have the same sort value.
            .order_by(ordering.nulls_last(), JobApplication.job_id)
            .limit(limit)
            .offset(offset)
        )
        items = await self.session.scalars(stmt)
        return list(items.all()), total

    async def get_for_user(
        self, job_id: uuid.UUID, user_id: uuid.UUID, *, for_update: bool = False
    ) -> JobApplication | None:
        stmt: Select[tuple[JobApplication]] = select(JobApplication).where(
            JobApplication.job_id == job_id,
            JobApplication.user_id == user_id,
        )
        if for_update:
            # Locks the row until commit, so two status changes at the same time
            # can't both read the same old_status.
            stmt = stmt.with_for_update()
        return await self.session.scalar(stmt)

    async def get_history(self, job_id: uuid.UUID) -> list[StatusHistory]:
        # Caller has already checked that job_id belongs to the user.
        stmt = (
            select(StatusHistory)
            .where(StatusHistory.job_id == job_id)
            .order_by(StatusHistory.changed_on, StatusHistory.history_id)
        )
        result = await self.session.scalars(stmt)
        return list(result.all())

    async def list_follow_ups(self, user_id: uuid.UUID, on: date) -> list[JobApplication]:
        stmt = (
            select(JobApplication)
            .where(
                JobApplication.user_id == user_id,
                JobApplication.follow_up_date <= on,
                JobApplication.status.in_(FOLLOW_UP_STATUSES),
            )
            .order_by(JobApplication.follow_up_date, JobApplication.job_id)
        )
        result = await self.session.scalars(stmt)
        return list(result.all())

    def add(self, application: JobApplication) -> None:
        self.session.add(application)

    def add_history(self, entry: StatusHistory) -> None:
        self.session.add(entry)

    async def delete_for_user(self, job_id: uuid.UUID, user_id: uuid.UUID) -> bool:
        # Bulk DELETE: Postgres removes the history rows (ON DELETE CASCADE).
        stmt = delete(JobApplication).where(
            JobApplication.job_id == job_id,
            JobApplication.user_id == user_id,
        )
        result = await self.session.execute(stmt)
        return result.rowcount > 0
