import io
import uuid
import zipfile

import pytest
from httpx import AsyncClient

API = ""
MAX = 5 * 1024 * 1024
PASSWORD = "Str0ng!Passw0rd"

PDF_BYTES = b"%PDF-1.7\n%test pdf body\n%%EOF"


def make_docx() -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("[Content_Types].xml", "<Types/>")
        archive.writestr("word/document.xml", "<w:document/>")
    return buffer.getvalue()


def make_plain_zip() -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("notes.txt", "not a cv")
    return buffer.getvalue()


async def auth_headers(client: AsyncClient) -> dict[str, str]:
    # Unique email per call, so tests never collide on 409.
    email = f"cv-{uuid.uuid4().hex[:12]}@example.com"
    register = await client.post(
        f"{API}/auth/register",
        json={"email": email, "password": PASSWORD, "user_name": "CV Tester"},
    )
    assert register.status_code == 201, register.text
    login = await client.post(f"{API}/auth/login", json={"email": email, "password": PASSWORD})
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


async def upload(
    client: AsyncClient,
    headers: dict[str, str],
    data: bytes = PDF_BYTES,
    filename: str = "cv.pdf",
    content_type: str = "application/pdf",
    cv_name: str | None = None,
):
    form = {"cv_name": cv_name} if cv_name is not None else None
    return await client.post(
        f"{API}/cvs",
        headers=headers,
        files={"file": (filename, data, content_type)},
        data=form,
    )


# --- upload -----------------------------------------------------------------


async def test_upload_pdf_returns_metadata_only(client: AsyncClient):
    headers = await auth_headers(client)
    response = await upload(client, headers)

    assert response.status_code == 201
    body = response.json()
    assert body["file_type"] == "PDF"
    assert body["file_size"] == len(PDF_BYTES)
    assert body["cv_name"] == "cv.pdf"
    assert "file_data" not in body


async def test_upload_docx(client: AsyncClient):
    headers = await auth_headers(client)
    response = await upload(
        client, headers, data=make_docx(), filename="cv.docx", cv_name="English CV"
    )

    assert response.status_code == 201
    assert response.json()["file_type"] == "DOCX"
    assert response.json()["cv_name"] == "English CV"


@pytest.mark.parametrize(
    "data",
    [b"just some text", make_plain_zip(), b""],
    ids=["text-pretending-pdf", "zip-not-docx", "empty"],
)
async def test_upload_rejects_fake_files(client: AsyncClient, data: bytes):
    headers = await auth_headers(client)
    # Filename and Content-Type say PDF; the bytes don't. Must still be rejected.
    response = await upload(client, headers, data=data)
    assert response.status_code == 415


async def test_upload_exactly_5_mb_is_allowed(client: AsyncClient):
    headers = await auth_headers(client)
    data = PDF_BYTES + b"0" * (MAX - len(PDF_BYTES))
    response = await upload(client, headers, data=data)
    assert response.status_code == 201
    assert response.json()["file_size"] == MAX


async def test_upload_over_5_mb_is_rejected(client: AsyncClient):
    headers = await auth_headers(client)
    data = PDF_BYTES + b"0" * (MAX - len(PDF_BYTES) + 1)
    response = await upload(client, headers, data=data)
    assert response.status_code == 413


async def test_upload_requires_token(client: AsyncClient):
    response = await upload(client, {})
    assert response.status_code == 401


# --- list / download --------------------------------------------------------


async def test_list_shows_only_own_cvs(client: AsyncClient):
    alice = await auth_headers(client)
    bob = await auth_headers(client)
    await upload(client, alice, cv_name="Alice CV")

    alice_list = await client.get(f"{API}/cvs", headers=alice)
    bob_list = await client.get(f"{API}/cvs", headers=bob)

    assert [cv["cv_name"] for cv in alice_list.json()] == ["Alice CV"]
    assert bob_list.json() == []


async def test_download_returns_original_bytes(client: AsyncClient):
    headers = await auth_headers(client)
    cv_id = (await upload(client, headers, cv_name="Lebenslauf Müller")).json()["cv_id"]

    response = await client.get(f"{API}/cvs/{cv_id}/download", headers=headers)

    assert response.status_code == 200
    assert response.content == PDF_BYTES
    assert response.headers["content-type"] == "application/pdf"
    disposition = response.headers["content-disposition"]
    assert disposition.startswith("attachment;")
    assert "filename*=UTF-8''Lebenslauf%20M%C3%BCller.pdf" in disposition


async def test_download_other_users_cv_is_404(client: AsyncClient):
    alice = await auth_headers(client)
    bob = await auth_headers(client)
    cv_id = (await upload(client, alice)).json()["cv_id"]

    response = await client.get(f"{API}/cvs/{cv_id}/download", headers=bob)
    assert response.status_code == 404


# --- rename -----------------------------------------------------------------


async def test_rename(client: AsyncClient):
    headers = await auth_headers(client)
    cv_id = (await upload(client, headers)).json()["cv_id"]

    response = await client.patch(
        f"{API}/cvs/{cv_id}", headers=headers, json={"cv_name": "  SAP CV  "}
    )

    assert response.status_code == 200
    assert response.json()["cv_name"] == "SAP CV"


async def test_rename_blank_name_is_422(client: AsyncClient):
    headers = await auth_headers(client)
    cv_id = (await upload(client, headers)).json()["cv_id"]

    response = await client.patch(f"{API}/cvs/{cv_id}", headers=headers, json={"cv_name": "   "})
    assert response.status_code == 422


async def test_rename_other_users_cv_is_404(client: AsyncClient):
    alice = await auth_headers(client)
    bob = await auth_headers(client)
    cv_id = (await upload(client, alice)).json()["cv_id"]

    response = await client.patch(f"{API}/cvs/{cv_id}", headers=bob, json={"cv_name": "Mine now"})
    assert response.status_code == 404


# --- delete -----------------------------------------------------------------


async def test_delete_then_download_is_404(client: AsyncClient):
    headers = await auth_headers(client)
    cv_id = (await upload(client, headers)).json()["cv_id"]

    delete = await client.delete(f"{API}/cvs/{cv_id}", headers=headers)
    download = await client.get(f"{API}/cvs/{cv_id}/download", headers=headers)

    assert delete.status_code == 204
    assert download.status_code == 404


async def test_delete_other_users_cv_is_404_and_keeps_it(client: AsyncClient):
    alice = await auth_headers(client)
    bob = await auth_headers(client)
    cv_id = (await upload(client, alice)).json()["cv_id"]

    response = await client.delete(f"{API}/cvs/{cv_id}", headers=bob)
    still_there = await client.get(f"{API}/cvs/{cv_id}/download", headers=alice)

    assert response.status_code == 404
    assert still_there.status_code == 200


async def test_rename_too_long_is_422(client: AsyncClient):
    headers = await auth_headers(client)
    cv_id = (await upload(client, headers)).json()["cv_id"]

    response = await client.patch(
        f"{API}/cvs/{cv_id}", headers=headers, json={"cv_name": "x" * 101}
    )
    assert response.status_code == 422


async def test_long_filename_is_cut_to_100(client: AsyncClient):
    headers = await auth_headers(client)
    response = await upload(client, headers, filename="a" * 150 + ".pdf")

    assert response.status_code == 201
    assert len(response.json()["cv_name"]) == 100
