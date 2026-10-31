from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.core.config import settings
from app.jobs.cleanup import delete_expired_tokens
from app.models import RevokedToken


@pytest.fixture
async def test_sessions():
    """Session factory for the test database (the job's default points at the real one)."""
    engine = create_async_engine(settings.test_database_url, poolclass=NullPool)
    yield async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    await engine.dispose()


async def _count_revoked(sessions: async_sessionmaker[AsyncSession]) -> int:
    async with sessions() as session:
        return await session.scalar(select(func.count()).select_from(RevokedToken)) or 0


async def test_cleanup_deletes_only_expired_tokens(
    client: AsyncClient, auth_headers, make_auth_headers, test_sessions
):
    # 1. Revoke a token, then pretend it expired an hour ago.
    assert (await client.post("/auth/logout", headers=auth_headers)).status_code in (200, 204)
    async with test_sessions() as session:
        await session.execute(
            update(RevokedToken).values(expires_on=datetime.now(UTC) - timedelta(hours=1))
        )
        await session.commit()

    # 2. Revoke a second token that is still valid in time.
    still_valid = await make_auth_headers("other@mail.com")
    assert (await client.post("/auth/logout", headers=still_valid)).status_code in (200, 204)
    assert await _count_revoked(test_sessions) == 2

    deleted = await delete_expired_tokens(test_sessions)

    assert deleted == 1
    assert await _count_revoked(test_sessions) == 1
    # The kept revocation still works: the logged-out token is still rejected.
    assert (await client.get("/auth/me", headers=still_valid)).status_code == 401


async def test_cleanup_with_nothing_to_delete(client: AsyncClient, test_sessions):
    assert await delete_expired_tokens(test_sessions) == 0
