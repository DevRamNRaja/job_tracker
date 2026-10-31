import uuid
from datetime import date

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundError
from app.models import ApplicationStatus, JobApplication, StatusHistory
from app.repositories.application_repository import ApplicationRepository
from app.repositories.cv_repository import CVRepository
from app.schemas.application import ApplicationCreate, ApplicationUpdate, StatusChange


class ApplicationService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.repo = ApplicationRepository(session)
        self.cv_repo = CVRepository(session)

    async def _check_cv_belongs_to_user(self, user_id: uuid.UUID, cv_id: uuid.UUID | None) -> None:
        # Without this, a user could link another user's CV by guessing its id.
        if cv_id is not None and await self.cv_repo.get_for_user(cv_id, user_id) is None:
            raise NotFoundError("CV Not Found")

    async def _get_own(
        self, user_id: uuid.UUID, job_id: uuid.UUID, *, for_update: bool = False
    ) -> JobApplication:
        application = await self.repo.get_for_user(job_id, user_id, for_update=for_update)
        if application is None:
            raise NotFoundError
        return application

    async def list_applications(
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
        search = (search or "").strip() or None
        return await self.repo.list_for_user(
            user_id,
            status=status,
            search=search,
            sort=sort,
            order=order,
            limit=limit,
            offset=offset,
        )

    async def create(self, user_id: uuid.UUID, data: ApplicationCreate) -> JobApplication:
        await self._check_cv_belongs_to_user(user_id, data.cv_id)

        application = JobApplication(
            user_id=user_id, status=ApplicationStatus.SAVED, **data.model_dump()
        )
        self.repo.add(application)
        await self.session.flush()  # assigns job_id, needed for the history row

        self.repo.add_history(
            StatusHistory(
                job_id=application.job_id,
                old_status=None,
                new_status=ApplicationStatus.SAVED,
            )
        )
        await self.session.commit()
        # Load server-set values (created_on, last_updated_on). Reading them
        # without refresh would trigger a lazy load and fail in async code.
        await self.session.refresh(application)
        return application

    async def get_with_history(
        self, user_id: uuid.UUID, job_id: uuid.UUID
    ) -> tuple[JobApplication, list[StatusHistory]]:
        application = await self._get_own(user_id, job_id)
        history = await self.repo.get_history(job_id)
        return application, history

    async def update(
        self, user_id: uuid.UUID, job_id: uuid.UUID, data: ApplicationUpdate
    ) -> JobApplication:
        application = await self._get_own(user_id, job_id)
        changes = data.model_dump(exclude_unset=True)
        if "cv_id" in changes:
            await self._check_cv_belongs_to_user(user_id, changes["cv_id"])

        for field, value in changes.items():
            setattr(application, field, value)

        await self.session.commit()
        await self.session.refresh(application)  # last_updated_on is set by the DB
        return application

    async def change_status(
        self, user_id: uuid.UUID, job_id: uuid.UUID, data: StatusChange
    ) -> JobApplication:
        application = await self._get_own(user_id, job_id, for_update=True)

        if application.status == data.status:
            # Same status again: no change and no history row. Commit (not
            # rollback) ends the transaction and releases the row lock; after a
            # rollback the loaded object could not be read any more (async).
            await self.session.commit()
            return application

        old_status = application.status
        application.status = data.status
        if data.applied_date is not None:
            application.applied_date = data.applied_date

        # Same transaction as the status change: both are saved or neither.
        self.repo.add_history(
            StatusHistory(
                job_id=application.job_id,
                old_status=old_status,
                new_status=data.status,
            )
        )
        await self.session.commit()
        await self.session.refresh(application)
        return application

    async def delete(self, user_id: uuid.UUID, job_id: uuid.UUID) -> None:
        deleted = await self.repo.delete_for_user(job_id, user_id)
        if not deleted:
            raise NotFoundError("Application not found")
        await self.session.commit()

    async def follow_ups(self, user_id: uuid.UUID, on: date) -> list[JobApplication]:
        return await self.repo.list_follow_ups(user_id, on)
