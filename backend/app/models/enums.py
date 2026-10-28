from enum import StrEnum

from sqlalchemy import Enum


class ApplicationStatus(StrEnum):
    SAVED = "SAVED"
    APPLIED = "APPLIED"
    INTERVIEW = "INTERVIEW"
    OFFER = "OFFER"
    REJECTED = "REJECTED"
    WITHDRAWN = "WITHDRAWN"


class FileType(StrEnum):
    PDF = "PDF"
    DOCX = "DOCX"


application_status_enum = Enum(ApplicationStatus, name="application_status")
file_type_enum = Enum(FileType, name="file_type")
