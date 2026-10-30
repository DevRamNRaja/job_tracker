import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import User


class UserRepository:
    """Database access for users. Never commits: the service owns the transaction"""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def get_by_id(self, user_id: uuid.UUID) -> User | None:
        return await self.session.get(User, user_id)

    async def get_by_email(self, email: str) -> User | None:
        result = await self.session.execute(select(User).where(User.email == email))
        return result.scalar_one_or_none()

    async def add(self, user: User) -> None:
        self.session.add(user)
        # flush sends the INSERT now, so a duplicate email fails here (IntegrityError)
        # and server defaults like created_on can be read back
        await self.session.flush()
        await self.session.refresh(user)
        return user
