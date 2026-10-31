import uuid
from datetime import date, datetime
from typing import Annotated, Literal
from urllib.parse import urlsplit

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    model_validator,
)

from app.models import ApplicationStatus
from app.models.job_application import JOB_URL_MAX_LENGTH, SHORT_TEXT_MAX_LENGTH

# Text columns have no database limit, so the API sets one.
DESCRIPTION_MAX_LENGTH = 50_000
NOTES_MAX_LENGTH = 10_000

ApplicationSort = Literal["created_on", "last_updated_on", "follow_up_date"]
SortOrder = Literal["asc", "desc"]


def _check_url(value: str) -> str:
    # Only http/https. Blocks "javascript:..." links, which would run code
    # when the frontend shows the URL as a clickable link (XSS).
    parts = urlsplit(value)
    if parts.scheme.lower() not in {"http", "https"} or not parts.netloc:
        raise ValueError("URL must start with http:// or https://")
    return value


RequiredText = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=SHORT_TEXT_MAX_LENGTH)
]
OptionalText = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=SHORT_TEXT_MAX_LENGTH)
]
JobUrl = Annotated[
    str,
    StringConstraints(strip_whitespace=True, max_length=JOB_URL_MAX_LENGTH),
    AfterValidator(_check_url),
]
Description = Annotated[str, Field(max_length=JOB_URL_MAX_LENGTH)]
Notes = Annotated[str, Field(max_length=NOTES_MAX_LENGTH)]


# --- requests ---------------------------------------------------------------


class ApplicationCreate(BaseModel):
    # extra="forbid": sending "status" (or any unknown field) is a 422.
    # New applications always start as SAVED.
    model_config = ConfigDict(extra="forbid")

    company: RequiredText
    job_title: RequiredText
    job_url: JobUrl | None = None
    location: OptionalText | None = None
    description: Description | None = None
    notes: Notes | None = None
    cv_id: uuid.UUID | None = None
    applied_date: date | None = None
    follow_up_date: date | None = None


class ApplicationUpdate(BaseModel):
    """Partial update. Only fields that are sent are changed.
    Status is not allowed here: it has its own endpoint (history row)."""

    model_config = ConfigDict(extra="forbid")

    company: RequiredText | None = None
    job_title: RequiredText | None = None
    job_url: RequiredText | None = None
    location: OptionalText | None = None
    description: Description | None = None
    notes: Notes | None = None
    cv_id: uuid.UUID | None = None
    applied_date: date | None = None
    follow_up_date: date | None = None

    @model_validator(mode="after")
    def _required_fields_not_null(self) -> "ApplicationUpdate":
        # Leaving company out is fine; sending "company": null is not.
        for name in ("company", "job_title"):
            if name in self.model_fields_set and getattr(self, name) is None:
                raise ValueError(f"{name} cannot be null")
            return self


class StatusChange(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: ApplicationStatus
    applied_date: date | None = None

    @model_validator(mode="after")
    def _applied_date_rule(self) -> "StatusChange":
        # The user always gives the date when moving to APPLIED. The server never
        # guesses it, because server "today" (UTC) can differ from the user's day.
        if self.status == ApplicationStatus.APPLIED and self.applied_date is None:
            raise ValueError("applied_date is required when status is APPLIED")
        if self.status != ApplicationStatus.APPLIED and self.applied_date is not None:
            raise ValueError("applied_date is only allowed when status is APPLIED")
        return self


# --- responses --------------------------------------------------------------


class ApplicationSummary(BaseModel):
    """List rows. No description/notes, so a page of 100 stays small."""

    model_config = ConfigDict(from_attributes=True)

    job_id: uuid.UUID
    cv_id: uuid.UUID | None
    company: str
    job_title: str
    job_url: str | None
    location: str | None
    status: ApplicationStatus
    applied_date: date | None
    follow_up_date: date | None
    created_on: datetime
    last_updated_on: datetime


class ApplicationRead(ApplicationSummary):
    description: str | None
    notes: str | None


class StatusHistoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    old_status: ApplicationStatus | None
    new_status: ApplicationStatus
    changed_on: datetime


class ApplicationDetail(ApplicationRead):
    history: list[StatusHistoryRead]


class ApplicationPage(BaseModel):
    items: list[ApplicationSummary]
    total: int
