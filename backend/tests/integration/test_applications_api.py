from httpx import AsyncClient

# Uses the conftest fixtures `client`, `auth_headers` and `make_auth_headers`.
# The client's base_url already includes /api/v1.

OTHER_USER = "other@mail.com"
PDF_BYTES = b"%PDF-1.7\n%test pdf body\n%%EOF"


async def create_app(client: AsyncClient, headers: dict[str, str], **fields) -> dict:
    body = {"company": "SAP SE", "job_title": "ABAP Developer", **fields}
    response = await client.post("/applications", headers=headers, json=body)
    assert response.status_code == 201, response.text
    return response.json()


async def set_status(
    client: AsyncClient,
    headers: dict[str, str],
    job_id: str,
    new_status: str,
    applied_date: str | None = None,
):
    body = {"status": new_status}
    if applied_date is not None:
        body["applied_date"] = applied_date
    return await client.patch(f"/applications/{job_id}/status", headers=headers, json=body)


async def upload_cv(client: AsyncClient, headers: dict[str, str]) -> str:
    response = await client.post(
        "/cvs", headers=headers, files={"file": ("cv.pdf", PDF_BYTES, "application/pdf")}
    )
    assert response.status_code == 201, response.text
    return response.json()["cv_id"]


async def list_companies(client: AsyncClient, headers: dict[str, str], query: str = "") -> list:
    response = await client.get(f"/applications{query}", headers=headers)
    assert response.status_code == 200, response.text
    return [item["company"] for item in response.json()["items"]]


# --- create / get -------------------------------------------------------------


async def test_create_starts_saved_with_first_history_row(client: AsyncClient, auth_headers):
    # Also guards the UUID default bug: create writes to both tables.
    created = await create_app(client, auth_headers)
    assert created["status"] == "SAVED"

    detail = await client.get(f"/applications/{created['job_id']}", headers=auth_headers)

    assert detail.status_code == 200
    history = detail.json()["history"]
    assert len(history) == 1
    assert history[0]["old_status"] is None
    assert history[0]["new_status"] == "SAVED"


async def test_create_with_status_is_422(client: AsyncClient, auth_headers):
    response = await client.post(
        "/applications",
        headers=auth_headers,
        json={"company": "SAP", "job_title": "Dev", "status": "OFFER"},
    )
    assert response.status_code == 422


async def test_create_with_javascript_url_is_422(client: AsyncClient, auth_headers):
    response = await client.post(
        "/applications",
        headers=auth_headers,
        json={"company": "SAP", "job_title": "Dev", "job_url": "javascript:alert(1)"},
    )
    assert response.status_code == 422


async def test_create_company_over_200_chars_is_422(client: AsyncClient, auth_headers):
    response = await client.post(
        "/applications", headers=auth_headers, json={"company": "x" * 201, "job_title": "Dev"}
    )
    assert response.status_code == 422


async def test_create_with_own_cv(client: AsyncClient, auth_headers):
    cv_id = await upload_cv(client, auth_headers)
    created = await create_app(client, auth_headers, cv_id=cv_id)
    assert created["cv_id"] == cv_id


async def test_create_with_other_users_cv_is_404(
    client: AsyncClient, auth_headers, make_auth_headers
):
    other = await make_auth_headers(OTHER_USER)
    other_cv = await upload_cv(client, other)

    response = await client.post(
        "/applications",
        headers=auth_headers,
        json={"company": "SAP", "job_title": "Dev", "cv_id": other_cv},
    )
    assert response.status_code == 404


async def test_list_returns_no_description(client: AsyncClient, auth_headers):
    await create_app(client, auth_headers, description="Long job ad text")
    response = await client.get("/applications", headers=auth_headers)
    assert "description" not in response.json()["items"][0]


# --- update -------------------------------------------------------------------


async def test_patch_changes_only_sent_fields(client: AsyncClient, auth_headers):
    created = await create_app(client, auth_headers, location="Walldorf")

    response = await client.patch(
        f"/applications/{created['job_id']}", headers=auth_headers, json={"notes": "Call HR"}
    )

    assert response.status_code == 200
    body = response.json()
    assert body["notes"] == "Call HR"
    assert body["location"] == "Walldorf"
    assert body["company"] == "SAP SE"


async def test_patch_with_status_is_422(client: AsyncClient, auth_headers):
    created = await create_app(client, auth_headers)
    response = await client.patch(
        f"/applications/{created['job_id']}", headers=auth_headers, json={"status": "OFFER"}
    )
    assert response.status_code == 422


async def test_patch_company_null_is_422(client: AsyncClient, auth_headers):
    created = await create_app(client, auth_headers)
    response = await client.patch(
        f"/applications/{created['job_id']}", headers=auth_headers, json={"company": None}
    )
    assert response.status_code == 422


async def test_patch_to_other_users_cv_is_404(client: AsyncClient, auth_headers, make_auth_headers):
    other = await make_auth_headers(OTHER_USER)
    other_cv = await upload_cv(client, other)
    created = await create_app(client, auth_headers)

    response = await client.patch(
        f"/applications/{created['job_id']}", headers=auth_headers, json={"cv_id": other_cv}
    )
    assert response.status_code == 404


# --- status -------------------------------------------------------------------


async def test_status_change_adds_history(client: AsyncClient, auth_headers):
    job_id = (await create_app(client, auth_headers))["job_id"]

    response = await set_status(client, auth_headers, job_id, "INTERVIEW")
    detail = await client.get(f"/applications/{job_id}", headers=auth_headers)

    assert response.status_code == 200
    assert response.json()["status"] == "INTERVIEW"
    last = detail.json()["history"][-1]
    assert (last["old_status"], last["new_status"]) == ("SAVED", "INTERVIEW")


async def test_same_status_adds_no_history(client: AsyncClient, auth_headers):
    job_id = (await create_app(client, auth_headers))["job_id"]
    await set_status(client, auth_headers, job_id, "INTERVIEW")

    response = await set_status(client, auth_headers, job_id, "INTERVIEW")
    detail = await client.get(f"/applications/{job_id}", headers=auth_headers)

    assert response.status_code == 200
    assert len(detail.json()["history"]) == 2  # SAVED + INTERVIEW only


async def test_applied_without_date_is_422(client: AsyncClient, auth_headers):
    job_id = (await create_app(client, auth_headers))["job_id"]
    response = await set_status(client, auth_headers, job_id, "APPLIED")
    assert response.status_code == 422


async def test_applied_with_date_sets_it(client: AsyncClient, auth_headers):
    job_id = (await create_app(client, auth_headers))["job_id"]
    response = await set_status(client, auth_headers, job_id, "APPLIED", "2026-10-30")

    assert response.status_code == 200
    assert response.json()["applied_date"] == "2026-10-30"


# --- list -------------------------------------------------------------------------


async def test_list_shows_only_own_with_total(client: AsyncClient, auth_headers, make_auth_headers):
    other = await make_auth_headers(OTHER_USER)
    await create_app(client, auth_headers, company="Mine 1")
    await create_app(client, auth_headers, company="Mine 2")
    await create_app(client, other, company="Theirs")

    response = await client.get("/applications?limit=1", headers=auth_headers)

    body = response.json()
    assert body["total"] == 2
    assert len(body["items"]) == 1
    assert body["items"][0]["company"].startswith("Mine")


async def test_list_filter_by_status(client: AsyncClient, auth_headers):
    job_id = (await create_app(client, auth_headers, company="Interviewing"))["job_id"]
    await create_app(client, auth_headers, company="Just saved")
    await set_status(client, auth_headers, job_id, "INTERVIEW")

    assert await list_companies(client, auth_headers, "?status=INTERVIEW") == ["Interviewing"]


async def test_search_is_case_insensitive_on_company_and_title(client: AsyncClient, auth_headers):
    await create_app(client, auth_headers, company="SAP SE", job_title="Developer")
    await create_app(client, auth_headers, company="Accenture", job_title="SAP Consultant")
    await create_app(client, auth_headers, company="BASF", job_title="Chemist")

    found = await list_companies(client, auth_headers, "?search=sap")
    assert sorted(found) == ["Accenture", "SAP SE"]


async def test_search_percent_is_literal(client: AsyncClient, auth_headers):
    await create_app(client, auth_headers, company="100% Remote GmbH")
    await create_app(client, auth_headers, company="Office GmbH")

    assert await list_companies(client, auth_headers, "?search=%25") == ["100% Remote GmbH"]


async def test_sort_by_follow_up_date_empty_last(client: AsyncClient, auth_headers):
    await create_app(client, auth_headers, company="Later", follow_up_date="2026-11-05")
    await create_app(client, auth_headers, company="No date")
    await create_app(client, auth_headers, company="Sooner", follow_up_date="2026-11-01")

    asc = await list_companies(client, auth_headers, "?sort=follow_up_date&order=asc")
    desc = await list_companies(client, auth_headers, "?sort=follow_up_date&order=desc")

    assert asc == ["Sooner", "Later", "No date"]
    assert desc == ["Later", "Sooner", "No date"]


async def test_limit_over_100_is_422(client: AsyncClient, auth_headers):
    response = await client.get("/applications?limit=101", headers=auth_headers)
    assert response.status_code == 422


async def test_unknown_sort_is_422(client: AsyncClient, auth_headers):
    response = await client.get("/applications?sort=password_hash", headers=auth_headers)
    assert response.status_code == 422


# --- follow-ups ---------------------------------------------------------------


async def test_follow_ups(client: AsyncClient, auth_headers):
    async def app_with(company: str, due: str, new_status: str | None) -> None:
        job_id = (await create_app(client, auth_headers, company=company, follow_up_date=due))[
            "job_id"
        ]
        if new_status == "APPLIED":
            await set_status(client, auth_headers, job_id, "APPLIED", "2026-10-01")
        elif new_status is not None:
            await set_status(client, auth_headers, job_id, new_status)

    await app_with("Applied due today", "2026-11-10", "APPLIED")
    await app_with("Interview overdue", "2026-11-01", "INTERVIEW")
    await app_with("Offer due", "2026-11-09", "OFFER")
    await app_with("Rejected", "2026-11-01", "REJECTED")
    await app_with("Saved", "2026-11-01", None)
    await app_with("Applied tomorrow", "2026-11-11", "APPLIED")

    response = await client.get("/applications/follow-ups?on=2026-11-10", headers=auth_headers)

    assert response.status_code == 200
    assert [item["company"] for item in response.json()] == [
        "Interview overdue",
        "Offer due",
        "Applied due today",
    ]


async def test_follow_ups_needs_date(client: AsyncClient, auth_headers):
    response = await client.get("/applications/follow-ups", headers=auth_headers)
    assert response.status_code == 422


# --- ownership / delete -----------------------------------------------------------


async def test_other_user_gets_404_everywhere(client: AsyncClient, auth_headers, make_auth_headers):
    other = await make_auth_headers(OTHER_USER)
    job_id = (await create_app(client, auth_headers))["job_id"]
    url = f"/applications/{job_id}"

    assert (await client.get(url, headers=other)).status_code == 404
    assert (await client.patch(url, headers=other, json={"notes": "x"})).status_code == 404
    assert (await set_status(client, other, job_id, "OFFER")).status_code == 404
    assert (await client.delete(url, headers=other)).status_code == 404
    assert (await client.get(url, headers=auth_headers)).status_code == 200


async def test_delete_then_get_is_404(client: AsyncClient, auth_headers):
    job_id = (await create_app(client, auth_headers))["job_id"]

    delete = await client.delete(f"/applications/{job_id}", headers=auth_headers)
    get = await client.get(f"/applications/{job_id}", headers=auth_headers)

    assert delete.status_code == 204
    assert get.status_code == 404


async def test_deleting_cv_unlinks_it_from_application(client: AsyncClient, auth_headers):
    cv_id = await upload_cv(client, auth_headers)
    job_id = (await create_app(client, auth_headers, cv_id=cv_id))["job_id"]

    await client.delete(f"/cvs/{cv_id}", headers=auth_headers)
    detail = await client.get(f"/applications/{job_id}", headers=auth_headers)

    assert detail.status_code == 200
    assert detail.json()["cv_id"] is None
