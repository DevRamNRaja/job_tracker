import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.cv_document import CV_NAME_MAX_LENGTH, FileType


class CVRead(BaseModel):
    """CV metadata. Never includes file_data."""

    model_config = ConfigDict(from_attributes=True)

    cv_id: uuid.UUID
    cv_name: str
    file_type: FileType
    file_size: int
    uploaded_on: datetime


class CVRename(BaseModel):
    # Whitespace is stripped before the length check, so "  " fails with 422.
    model_config = ConfigDict(str_strip_whitespace=True)

    cv_name: str = Field(min_length=1, max_length=CV_NAME_MAX_LENGTH)
