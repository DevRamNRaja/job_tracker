import uuid

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import undefer

from app.models.cv_document import CVDocument


class CVRepository:
    """Queries for cv_documents. Every query filters by user_id. Never commits"""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def list_for_user(self, user_id: uuid.UUID) -> list[CVDocument]:
        # file_data is deferred, so this does not load the file bytes.
        stmt = (
            select(CVDocument)
            .where(CVDocument.user_id == user_id)
            .order_by(CVDocument.uploaded_on.desc())
        )
        result = await self.session.scalars(stmt)
        return list(result.all())

    async def get_for_user(
        self, cv_id: uuid.UUID, user_id: uuid.UUID, *, with_data: bool = False
    ) -> CVDocument | None:
        stmt = select(CVDocument).where(CVDocument.cv_id == cv_id, CVDocument.user_id == user_id)
        if with_data:
            # Load file_data in the same query. Touching a deferred column later
            # in async code would raise MissingGreenlet.
            stmt = stmt.options(undefer(CVDocument.file_data))
        return await self.session.scalar(stmt)

    def add(self, cv: CVDocument) -> None:
        self.session.add(cv)

    async def delete_for_user(self, cv_id: uuid.UUID, user_id: uuid.UUID) -> bool:
        # Bulk DELETE instead of session.delete(): the database handles
        # ON DELETE SET NULL on job_applications.cv_id, and the ORM never tries
        # to load the (lazy="raise") relationship.
        stmt = delete(CVDocument).where(CVDocument.cv_id == cv_id, CVDocument.user_id == user_id)
        result = await self.session.execute(stmt)
        return result.rowcount > 0

    async def count_for_user(self, user_id: uuid.UUID) -> int:
        stmt = select(func.count()).select_from(CVDocument).where(CVDocument.user_id == user_id)
        return await self.session.scalar(stmt)
