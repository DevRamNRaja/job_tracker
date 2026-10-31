from datetime import date

import pytest
from pydantic import ValidationError

from app.models import ApplicationStatus
from app.schemas.application import ApplicationCreate, ApplicationUpdate, StatusChange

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


def test_update_rejects_status():
    with pytest.raises(ValidationError):
        ApplicationUpdate(status="APPLIED")


def test_applied_requires_date():
    with pytest.raises(ValidationError):
        StatusChange(status=ApplicationStatus.APPLIED)
    change = StatusChange(status=ApplicationStatus.APPLIED, applied_date=date(2026, 10, 30))
    assert change.applied_date == date(2026, 10, 30)


def test_applied_date_only_with_applied():
    with pytest.raises(ValidationError):
        StatusChange(status=ApplicationStatus.INTERVIEW, applied_date=date(2026, 10, 30))
