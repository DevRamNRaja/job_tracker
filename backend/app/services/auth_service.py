from dataclasses import dataclass
from datetime import UTC, datetime

import jwt
from anyio import to_thread
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import (
    AuthenticationError,
    EmailAlreadyRegisteredError,
    InvalidCredentialsError,
)
from app.core.security import (
    AccessToken,
    TokenPayload,
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)
from app.models import User
from app.repositories.token_repository import TokenRepository
from app.repositories.user_repository import UserRepository
from app.schemas.auth import LoginRequest, RegisterRequest


@dataclass(frozen=True)
class AuthenticatedUser:
    user: User
    token: TokenPayload  # needed by logout (jti + expiry)


# Compared against when the email is unknown, so "unknown email" takes as long as
# "wrong password" and response times don't reveal which emails exist.
# Computed once at import, so even the first failed login isn't slower.
_DUMMY_HASH = hash_password("dummy-password-for-timing")


class AuthService:
    """Register, login, logout and token checks. Owns the transaction (Commits)"""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.users = UserRepository(session)
        self.tokens = TokenRepository(session)

    async def register(self, data: RegisterRequest) -> User:
        if await self.users.get_by_email(data.email) is not None:
            raise EmailAlreadyRegisteredError()

        # bcrypt is CPU-heavy: run it in a worker thread so the event loop isn't blocked
        password_hash = await to_thread.run_sync(hash_password, data.password.get_secret_value())
        user = User(email=data.email, password_hash=password_hash, user_name=data.user_name)
        try:
            await self.users.add(user)
        except IntegrityError:
            # Two registrations with the same email at the same moment: the check above
            # passed for both, the unique constraint catches the second one.
            await self.session.rollback()
            raise EmailAlreadyRegisteredError() from None
        await self.session.commit()
        return user

    async def login(self, data: LoginRequest) -> AccessToken:
        user = await self.users.get_by_email(data.email)
        password = data.password.get_secret_value()
        stored_hash = user.password_hash if user else _DUMMY_HASH

        password_ok = await to_thread.run_sync(verify_password, password, stored_hash)
        if user is None or not password_ok:
            raise InvalidCredentialsError()
        return create_access_token(user.user_id)

    async def authenticate(self, token: str) -> AuthenticatedUser:
        """Signature -> expiry -> not revoked -> user still exists. Any failure: 401."""
        try:
            payload = decode_access_token(token)
        except jwt.InvalidTokenError:
            raise AuthenticationError() from None

        if await self.tokens.is_revoked(payload.jti):
            raise AuthenticationError()

        user = await self.users.get_by_id(payload.user_id)
        if user is None:  # account deleted after the token was issued
            raise AuthenticationError()
        return AuthenticatedUser(user=user, token=payload)

    async def logout(self, token: TokenPayload) -> None:
        await self.tokens.revoke(token.jti, token.user_id, token.expires_at)
        await self.session.commit()

    async def delete_expired_tokens(self) -> int:
        """Used by the scheduler: revoked tokens past their expiry are useless."""
        deleted = await self.tokens.delete_expired(datetime.now(UTC))
        await self.session.commit()
        return deleted
