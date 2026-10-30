"""Pure unit tests: no database, no HTTP."""

import time
import uuid

import jwt
import pytest

from app.core.config import settings
from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    password_policy_errors,
    verify_password,
)


def test_valid_password_has_no_errors() -> None:
    assert password_policy_errors("Valid#Pass123") == []


def test_weak_password_reports_every_broken_rule() -> None:
    errors = password_policy_errors("short")

    assert len(errors) == 4  # length, uppercase, number, special


def test_password_over_72_bytes_is_rejected() -> None:
    # "ä" is 2 bytes in UTF-8: 40 characters but 80 bytes
    assert "at most 72 bytes" in password_policy_errors("Aa1#" + "ä" * 36)


def test_hash_and_verify() -> None:
    hashed = hash_password("Valid#Pass123")

    assert hashed != "Valid#Pass123"
    assert verify_password("Valid#Pass123", hashed)
    assert not verify_password("Wrong#Pass123", hashed)


def test_token_round_trip() -> None:
    user_id = uuid.uuid4()
    access = create_access_token(user_id)

    payload = decode_access_token(access.token)

    assert payload.user_id == user_id
    assert payload.jti == access.jti
    assert isinstance(payload.jti, uuid.UUID)  # catches jti = uuid.UUID / uuid.uuid4 slips


def test_each_token_gets_a_new_jti() -> None:
    user_id = uuid.uuid4()

    assert create_access_token(user_id).jti != create_access_token(user_id).jti


def test_tampered_token_is_rejected() -> None:
    token = create_access_token(uuid.uuid4()).token

    with pytest.raises(jwt.InvalidTokenError):
        decode_access_token(token[:-2] + "xx")


def test_expired_token_is_rejected() -> None:
    claims = {"sub": str(uuid.uuid4()), "jti": str(uuid.uuid4()), "exp": int(time.time()) - 10}
    token = jwt.encode(claims, settings.jwt_secret, algorithm=settings.jwt_algorithm)

    with pytest.raises(jwt.ExpiredSignatureError):
        decode_access_token(token)


def test_unsigned_token_is_rejected() -> None:
    claims = {"sub": str(uuid.uuid4()), "jti": str(uuid.uuid4()), "exp": int(time.time()) + 60}
    token = jwt.encode(claims, key=None, algorithm="none")

    with pytest.raises(jwt.InvalidTokenError):
        decode_access_token(token)
