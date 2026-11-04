from datetime import date

import pytest
from pydantic import ValidationError

from app.models import ApplicationStatus
from app.models.job_application import JOB_URL_MAX_LENGTH
from app.schemas.application import (
    DESCRIPTION_MAX_LENGTH,
    ApplicationCreate,
    ApplicationUpdate,
    StatusChange,
)

BASE = {"company": "SAP", "job_title": "ABAP Developer"}


@pytest.mark.parametrize(
    "url",
    ["https://jobs.sap.com/123", "http://example.com", "HTTPS://EXAMPLE.COM/x"],
)
def test_http_urls_allowed(url: str):
    assert ApplicationCreate(**BASE, job_url=url).job_url == url


@pytest.mark.parametrize(
    "url",
    ["javascript:alert(1)", "ftp://example.com", "example.com", "https://", ""],
    ids=["javascript", "ftp", "no-scheme", "no-host", "empty"],
)
def test_other_urls_rejected(url: str):
    with pytest.raises(ValidationError):
        ApplicationCreate(**BASE, job_url=url)


def test_create_rejects_status():
    with pytest.raises(ValidationError):
        ApplicationCreate(**BASE, status="APPLIED")


def test_create_rejects_blank_company():
    with pytest.raises(ValidationError):
        ApplicationCreate(company="   ", job_title="Dev")


def test_update_rejects_null_company_but_allows_missing():
    with pytest.raises(ValidationError):
        ApplicationUpdate(company=None)
    assert ApplicationUpdate(notes="x").model_dump(exclude_unset=True) == {"notes": "x"}


def test_update_rejects_null_job_title():
    # Without this check, null reaches the NOT NULL column and the API answers 500.
    with pytest.raises(ValidationError):
        ApplicationUpdate(job_title=None)


def test_update_rejects_status():
    with pytest.raises(ValidationError):
        ApplicationUpdate(status="APPLIED")


# --- update uses the same URL rules as create --------------------------------


@pytest.mark.parametrize(
    "url",
    ["javascript:alert(1)", "ftp://example.com", "example.com"],
    ids=["javascript", "ftp", "no-scheme"],
)
def test_update_rejects_non_http_urls(url: str):
    with pytest.raises(ValidationError):
        ApplicationUpdate(job_url=url)


def test_update_allows_long_url_up_to_the_column_limit():
    # Real job links (LinkedIn with tracking parameters) are often longer than 200 chars.
    prefix = "https://example.com/"
    url = prefix + "a" * (JOB_URL_MAX_LENGTH - len(prefix))
    assert ApplicationUpdate(job_url=url).job_url == url
    with pytest.raises(ValidationError):
        ApplicationUpdate(job_url=url + "a")


def test_update_can_clear_the_url():
    assert ApplicationUpdate(job_url=None).model_dump(exclude_unset=True) == {"job_url": None}


# --- description limit ----------------------------------------------------------


@pytest.mark.parametrize("schema", [ApplicationCreate, ApplicationUpdate])
def test_description_allows_a_full_job_posting(schema: type[ApplicationCreate | ApplicationUpdate]):
    # Pasted job descriptions are often 3,000-8,000 chars; the limit is far above that.
    fields = BASE if schema is ApplicationCreate else {}
    assert schema(**fields, description="x" * DESCRIPTION_MAX_LENGTH)
    with pytest.raises(ValidationError):
        schema(**fields, description="x" * (DESCRIPTION_MAX_LENGTH + 1))


# --- status changes ----------------------------------------------------------------


def test_applied_requires_date():
    with pytest.raises(ValidationError):
        StatusChange(status=ApplicationStatus.APPLIED)
    change = StatusChange(status=ApplicationStatus.APPLIED, applied_date=date(2026, 10, 30))
    assert change.applied_date == date(2026, 10, 30)


def test_applied_date_only_with_applied():
    with pytest.raises(ValidationError):
        StatusChange(status=ApplicationStatus.INTERVIEW, applied_date=date(2026, 10, 30))
