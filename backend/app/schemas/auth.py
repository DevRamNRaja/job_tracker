import uuid
from datetime import datetime
from typing import Annotated

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    EmailStr,
    SecretStr,
    StringConstraints,
    field_validator,
)

from app.core.security import password_policy_errors

UserName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


def _normalize_email(email: str) -> str:
    # One account per address, no matter how it was typed
    return email.strip().lower()


NormalizedEmail = Annotated[EmailStr, AfterValidator(_normalize_email)]


# ------------ Requests  ------------


class RegisterRequest(BaseModel):
    email: NormalizedEmail
    # SecretStr: the password is masked in logs and reprs
    password: SecretStr
    user_name: UserName

    @field_validator("password")
    @classmethod
    def check_password_policy(cls, v: SecretStr) -> SecretStr:
        errors = password_policy_errors(v.get_secret_value())
        if errors:
            raise ValueError("Password must Contain " + ", ".join(errors))
        return v


class LoginRequest(BaseModel):
    email: NormalizedEmail
    password: SecretStr  # no policy check here: login only compares against the stored hash


# ------------- Responses -------------


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int  # seconds


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)  # build directly from the User Model

    user_id: uuid.UUID
    email: str
    user_name: str
    created_on: datetime
