import httpx

from tests.conftest import PASSWORD, login, register

# ---------- Register ----------


async def test_register_returns_user_without_password(client: httpx.AsyncClient) -> None:
    response = await register(client, email="Ram@Mail.COM")

    assert response.status_code == 201
    body = response.json()
    assert body["email"] == "ram@mail.com"  # normalised
    assert body["user_name"] == "Ram"
    assert "password" not in response.text
    assert "password_hash" not in body


async def test_register_duplicate_email_returns_409(client: httpx.AsyncClient) -> None:
    await register(client)
    response = await register(client, email="RAM@mail.com")  # same email, other case

    assert response.status_code == 409


async def test_register_weak_password_lists_all_rules_without_echoing_it(
    client: httpx.AsyncClient,
) -> None:
    response = await client.post(
        "/auth/register", json={"email": "a@b.de", "password": "weakpass", "user_name": "A"}
    )

    assert response.status_code == 422
    message = response.json()["detail"][0]["msg"]
    for rule in ("10 characters", "uppercase", "number", "special"):
        assert rule in message
    assert "weakpass" not in response.text


# ---------- Login ----------


async def test_login_returns_bearer_token(client: httpx.AsyncClient) -> None:
    await register(client)
    response = await client.post(
        "/auth/login", json={"email": "ram@mail.com", "password": PASSWORD}
    )

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["expires_in"] > 0
    assert body["access_token"]


async def test_login_wrong_password_and_unknown_email_look_the_same(
    client: httpx.AsyncClient,
) -> None:
    await register(client)
    wrong_password = await client.post(
        "/auth/login", json={"email": "ram@mail.com", "password": "Wrong#Pass123"}
    )
    unknown_email = await client.post(
        "/auth/login", json={"email": "nobody@mail.com", "password": PASSWORD}
    )

    assert wrong_password.status_code == unknown_email.status_code == 401
    assert wrong_password.json() == unknown_email.json()


# ---------- Me ----------


async def test_me_returns_current_user(
    client: httpx.AsyncClient, auth_headers: dict[str, str]
) -> None:
    response = await client.get("/auth/me", headers=auth_headers)

    assert response.status_code == 200
    assert response.json()["email"] == "ram@mail.com"


async def test_me_without_token_returns_401(client: httpx.AsyncClient) -> None:
    response = await client.get("/auth/me")

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


async def test_me_with_invalid_token_returns_401(client: httpx.AsyncClient) -> None:
    response = await client.get("/auth/me", headers={"Authorization": "Bearer not-a-token"})

    assert response.status_code == 401


# ---------- Logout ----------


async def test_logout_revokes_the_token(
    client: httpx.AsyncClient, auth_headers: dict[str, str]
) -> None:
    logout = await client.post("/auth/logout", headers=auth_headers)
    me_after = await client.get("/auth/me", headers=auth_headers)

    assert logout.status_code == 204
    assert me_after.status_code == 401  # same token, now rejected


async def test_logout_only_revokes_that_token(client: httpx.AsyncClient) -> None:
    await register(client)
    first = {"Authorization": f"Bearer {await login(client)}"}
    second = {"Authorization": f"Bearer {await login(client)}"}  # e.g. another device

    await client.post("/auth/logout", headers=first)

    assert (await client.get("/auth/me", headers=first)).status_code == 401
    assert (await client.get("/auth/me", headers=second)).status_code == 200
