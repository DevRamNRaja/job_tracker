import io
import zipfile

import pytest
from httpx import AsyncClient

# The `client` fixture's base_url already includes /api/v1.
MAX = 5 * 1024 * 1024
PDF_BYTES = b"%PDF-1.7\n%test pdf body\n%%EOF"
OTHER_USER = "other@mail.com"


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
        "/cvs",
        headers=headers,
        files={"file": (filename, data, content_type)},
        data=form,
    )


# --- upload -----------------------------------------------------------------


async def test_upload_pdf_returns_metadata_only(client: AsyncClient, auth_headers):
    response = await upload(client, auth_headers)

    assert response.status_code == 201
    body = response.json()
    assert body["file_type"] == "PDF"
    assert body["file_size"] == len(PDF_BYTES)
    assert body["cv_name"] == "cv.pdf"
    assert "file_data" not in body


async def test_upload_docx(client: AsyncClient, auth_headers):
    response = await upload(
        client, auth_headers, data=make_docx(), filename="cv.docx", cv_name="English CV"
    )

    assert response.status_code == 201
    assert response.json()["file_type"] == "DOCX"
    assert response.json()["cv_name"] == "English CV"


@pytest.mark.parametrize(
    "data",
    [b"just some text", make_plain_zip(), b""],
    ids=["text-pretending-pdf", "zip-not-docx", "empty"],
)
async def test_upload_rejects_fake_files(client: AsyncClient, auth_headers, data: bytes):
    # Filename and Content-Type say PDF; the bytes don't. Must still be rejected.
    response = await upload(client, auth_headers, data=data)
    assert response.status_code == 415


async def test_upload_exactly_5_mb_is_allowed(client: AsyncClient, auth_headers):
    data = PDF_BYTES + b"0" * (MAX - len(PDF_BYTES))
    response = await upload(client, auth_headers, data=data)

    assert response.status_code == 201
    assert response.json()["file_size"] == MAX


async def test_upload_over_5_mb_is_rejected(client: AsyncClient, auth_headers):
    data = PDF_BYTES + b"0" * (MAX - len(PDF_BYTES) + 1)
    response = await upload(client, auth_headers, data=data)
    assert response.status_code == 413


async def test_upload_requires_token(client: AsyncClient):
    response = await upload(client, {})
    assert response.status_code == 401


async def test_long_filename_is_cut_to_100(client: AsyncClient, auth_headers):
    response = await upload(client, auth_headers, filename="a" * 150 + ".pdf")

    assert response.status_code == 201
    assert len(response.json()["cv_name"]) == 100


# --- list / download --------------------------------------------------------


async def test_list_shows_only_own_cvs(client: AsyncClient, auth_headers, make_auth_headers):
    other = await make_auth_headers(OTHER_USER)
    await upload(client, auth_headers, cv_name="Ram CV")

    own_list = await client.get("/cvs", headers=auth_headers)
    other_list = await client.get("/cvs", headers=other)

    assert [cv["cv_name"] for cv in own_list.json()] == ["Ram CV"]
    assert other_list.json() == []


async def test_download_returns_original_bytes(client: AsyncClient, auth_headers):
    cv_id = (await upload(client, auth_headers, cv_name="Lebenslauf Müller")).json()["cv_id"]

    response = await client.get(f"/cvs/{cv_id}/download", headers=auth_headers)

    assert response.status_code == 200
    assert response.content == PDF_BYTES
    assert response.headers["content-type"] == "application/pdf"
    disposition = response.headers["content-disposition"]
    assert disposition.startswith("attachment;")
    assert "filename*=UTF-8''Lebenslauf%20M%C3%BCller.pdf" in disposition


async def test_download_other_users_cv_is_404(client: AsyncClient, auth_headers, make_auth_headers):
    other = await make_auth_headers(OTHER_USER)
    cv_id = (await upload(client, auth_headers)).json()["cv_id"]

    response = await client.get(f"/cvs/{cv_id}/download", headers=other)
    assert response.status_code == 404


# --- rename -----------------------------------------------------------------


async def test_rename(client: AsyncClient, auth_headers):
    cv_id = (await upload(client, auth_headers)).json()["cv_id"]

    response = await client.patch(
        f"/cvs/{cv_id}", headers=auth_headers, json={"cv_name": "  SAP CV  "}
    )

    assert response.status_code == 200
    assert response.json()["cv_name"] == "SAP CV"


async def test_rename_blank_name_is_422(client: AsyncClient, auth_headers):
    cv_id = (await upload(client, auth_headers)).json()["cv_id"]

    response = await client.patch(f"/cvs/{cv_id}", headers=auth_headers, json={"cv_name": "   "})
    assert response.status_code == 422


async def test_rename_too_long_is_422(client: AsyncClient, auth_headers):
    cv_id = (await upload(client, auth_headers)).json()["cv_id"]

    response = await client.patch(
        f"/cvs/{cv_id}", headers=auth_headers, json={"cv_name": "x" * 101}
    )
    assert response.status_code == 422


async def test_rename_other_users_cv_is_404(client: AsyncClient, auth_headers, make_auth_headers):
    other = await make_auth_headers(OTHER_USER)
    cv_id = (await upload(client, auth_headers)).json()["cv_id"]

    response = await client.patch(f"/cvs/{cv_id}", headers=other, json={"cv_name": "Mine now"})
    assert response.status_code == 404


# --- delete -----------------------------------------------------------------


async def test_delete_then_download_is_404(client: AsyncClient, auth_headers):
    cv_id = (await upload(client, auth_headers)).json()["cv_id"]

    delete = await client.delete(f"/cvs/{cv_id}", headers=auth_headers)
    download = await client.get(f"/cvs/{cv_id}/download", headers=auth_headers)

    assert delete.status_code == 204
    assert download.status_code == 404


async def test_delete_other_users_cv_is_404_and_keeps_it(
    client: AsyncClient, auth_headers, make_auth_headers
):
    other = await make_auth_headers(OTHER_USER)
    cv_id = (await upload(client, auth_headers)).json()["cv_id"]

    response = await client.delete(f"/cvs/{cv_id}", headers=other)
    still_there = await client.get(f"/cvs/{cv_id}/download", headers=auth_headers)

    assert response.status_code == 404
    assert still_there.status_code == 200


# --- limit ------------------------------------------------------------------


async def test_upload_over_limit_is_409(client: AsyncClient, auth_headers, monkeypatch):
    # Lower the limit to 2 for this test only; monkeypatch restores it afterwards.
    monkeypatch.setattr("app.services.cv_service.MAX_CVS_PER_USER", 2)
    first = (await upload(client, auth_headers)).json()["cv_id"]
    await upload(client, auth_headers)

    over = await upload(client, auth_headers)
    assert over.status_code == 409
    assert "at most 2 CVs" in over.json()["detail"]

    # Deleting one frees a slot again.
    await client.delete(f"/cvs/{first}", headers=auth_headers)
    assert (await upload(client, auth_headers)).status_code == 201
