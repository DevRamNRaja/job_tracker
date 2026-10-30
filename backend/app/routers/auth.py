from fastapi import APIRouter, status

from app.core.config import settings
from app.core.dependencies import Authenticated, AuthServiceDep, CurrentUser
from app.models import User
from app.schemas.auth import LoginRequest, RegisterRequest, TokenResponse, UserOut

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", status_code=status.HTTP_201_CREATED, response_model=UserOut)
async def register(data: RegisterRequest, auth: AuthServiceDep) -> User:
    return await auth.register(data)


@router.post("/login", response_model=TokenResponse)
async def login(data: LoginRequest, auth: AuthServiceDep) -> TokenResponse:
    access = await auth.login(data)
    return TokenResponse(
        access_token=access.token,
        expires_in=settings.access_token_expire_minutes * 60,
    )


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(authenticated: Authenticated, auth: AuthServiceDep) -> None:
    await auth.logout(authenticated.token)


@router.get("/me", response_model=UserOut)
async def me(user: CurrentUser) -> User:
    return user
