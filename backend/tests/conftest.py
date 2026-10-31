"""Shared test fixtures.

API tests run against a separate PostgreSQL database (TEST_DATABASE_URL), never the
real one. Tables are created once per test run and emptied before every test.
"""

from collections.abc import AsyncGenerator

import httpx
import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.pool import NullPool

from app.core.config import settings
from app.core.dependencies import get_db
from app.main import app
from app.models import Base

API = "/api/v1"
PASSWORD = "Valid#Pass123"


@pytest.fixture(scope="session")
async def engine() -> AsyncGenerator[AsyncEngine]:
    if not settings.test_database_url:
        pytest.skip("TEST_DATABASE_URL is not set")
    if settings.test_database_url == settings.database_url:
        pytest.exit("TEST_DATABASE_URL must differ from DATABASE_URL (tests wipe all data)")

    # NullPool: no connections kept between tests, avoids event-loop clashes
    engine = create_async_engine(settings.test_database_url, poolclass=NullPool)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    yield engine
    await engine.dispose()


async def _clean_tables(engine: AsyncEngine) -> None:
    tables = ", ".join(t.name for t in Base.metadata.sorted_tables)
    async with engine.begin() as conn:
        await conn.execute(text(f"TRUNCATE {tables} CASCADE"))


@pytest.fixture
async def client(engine: AsyncEngine) -> AsyncGenerator[httpx.AsyncClient]:
    await _clean_tables(engine)  # every API test starts with an empty database
    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async def _test_db() -> AsyncGenerator[AsyncSession]:
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = _test_db
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url=f"http://test{API}") as c:
        yield c
    app.dependency_overrides.clear()


async def register(client: httpx.AsyncClient, email: str = "ram@mail.com") -> httpx.Response:
    return await client.post(
        "/auth/register", json={"email": email, "password": PASSWORD, "user_name": "Ram"}
    )


async def login(client: httpx.AsyncClient, email: str = "ram@mail.com") -> str:
    response = await client.post("/auth/login", json={"email": email, "password": PASSWORD})
    assert response.status_code == 200, response.text
    return response.json()["access_token"]
    """A registered, logged-in user. Use in any test that needs authentication."""
    await register(client)
    token = await login(client)
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def make_auth_headers(client: httpx.AsyncClient):
    """Factory: register + log in any user. Use when a test needs a second user."""

    async def _make(email: str) -> dict[str, str]:
        response = await register(client, email)
        assert response.status_code == 201, response.text
        token = await login(client, email)
        return {"Authorization": f"Bearer {token}"}

    return _make


@pytest.fixture
async def auth_headers(make_auth_headers) -> dict[str, str]:
    """A registered, logged-in user. Use in any test that needs authentication."""
    return await make_auth_headers("ram@mail.com")
