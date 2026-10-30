import uuid
from datetime import datetime

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import RevokedToken


class TokenRepository:
    """Database access for revoked tokens (logout). Never commits."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def revoke(self, jti: uuid.UUID, user_id: uuid.UUID, expires_on: datetime) -> None:
        # ON CONFLICT DO NOTHING: logging out twice with the same token is not an error
        stmt = (
            insert(RevokedToken)
            .values(jti=jti, user_id=user_id, expires_on=expires_on)
            .on_conflict_do_nothing(index_elements=[RevokedToken.jti])
        )
        await self.session.execute(stmt)

    async def is_revoked(self, jti: uuid.UUID) -> bool:
        result = await self.session.execute(select(RevokedToken.jti).where(RevokedToken.jti == jti))
        return result.scalar_one_or_none() is not None

    async def delete_expired(self, now: datetime) -> int:
        """Remove rows whose token has expired anyway. Returns the number deleted"""
        result = await self.session.execute(
            delete(RevokedToken).where(RevokedToken.expires_on < now)
        )
        return result.rowcount
