import logging

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.database import AsyncSessionLocal
from app.services.auth_service import AuthService

logger = logging.getLogger(__name__)


async def delete_expired_tokens(
    session_factory: async_sessionmaker[AsyncSession] = AsyncSessionLocal,
) -> int:
    """Remove revoked tokens that are past their expiry.

    Runs outside any request, so it opens its own session instead of using get_db.
    The session factory is a parameter so tests can point it at the test database.
    """
    async with session_factory() as session:
        deleted = await AuthService(session).delete_expired_tokens()
    logger.info("Deleted %d expired revoked tokens", deleted)
    return deleted
