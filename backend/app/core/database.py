from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import settings

engine = create_async_engine(
    settings.database_url,
    echo=False,  # True prints every SQL query, useful for debugging
    pool_pre_ping=True,  # checks a connection is alive before using it
)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,  # objects stay readable after commit (required for async)
    autoflush=False,
)
