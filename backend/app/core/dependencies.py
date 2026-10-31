from collections.abc import AsyncGenerator
from typing import Annotated

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import AsyncSessionLocal
from app.core.exceptions import AuthenticationError
from app.models import User
from app.services.application_service import ApplicationService
from app.services.auth_service import AuthenticatedUser, AuthService
from app.services.cv_service import CVService

# auto_error=False: a missing header goes through our own 401 (same shape as other errors)
bearer_scheme = HTTPBearer(auto_error=False)


async def get_db() -> AsyncGenerator[AsyncSession]:
    async with AsyncSessionLocal() as session:
        yield session


DbSession = Annotated[AsyncSession, Depends(get_db)]


def get_auth_service(session: DbSession) -> AuthService:
    return AuthService(session)


AuthServiceDep = Annotated[AuthService, Depends(get_auth_service)]


async def get_authenticated(
    auth: AuthServiceDep,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
) -> AuthenticatedUser:
    if credentials is None:
        raise AuthenticationError()
    return await auth.authenticate(credentials.credentials)


Authenticated = Annotated[AuthenticatedUser, Depends(get_authenticated)]


async def get_current_user(authenticated: Authenticated) -> User:
    return authenticated.user


# Use this in every protected endpoint: `user: CurrentUser`
CurrentUser = Annotated[User, Depends(get_current_user)]


def get_cv_service(session: DbSession) -> CVService:
    return CVService(session)


CVServiceDep = Annotated[CVService, Depends(get_cv_service)]


def get_application_service(session: DbSession) -> ApplicationService:
    return ApplicationService(session)


ApplicationServiceDep = Annotated[ApplicationService, Depends(get_application_service)]
