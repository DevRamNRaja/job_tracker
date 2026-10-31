import uuid
from datetime import date, datetime
from typing import TYPE_CHECKING

from sqlalchemy import Date, DateTime, ForeignKey, Index, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base
from app.models.enums import ApplicationStatus, application_status_enum

if TYPE_CHECKING:
    from app.models.cv_document import CVDocument
    from app.models.status_history import StatusHistory

SHORT_TEXT_MAX_LENGTH = 200
JOB_URL_MAX_LENGTH = 2048


class JobApplication(Base):
    __tablename__ = "job_applications"

    job_id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.user_id", ondelete="CASCADE"))
    cv_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("cv_documents.cv_id", ondelete="SET NULL")
    )
    company: Mapped[str] = mapped_column(String(SHORT_TEXT_MAX_LENGTH))
    job_title: Mapped[str] = mapped_column(String(SHORT_TEXT_MAX_LENGTH))
    job_url: Mapped[str | None] = mapped_column(String(JOB_URL_MAX_LENGTH))
    location: Mapped[str | None] = mapped_column(String(SHORT_TEXT_MAX_LENGTH))
    description: Mapped[str | None] = mapped_column(Text)

    status: Mapped[ApplicationStatus] = mapped_column(
        application_status_enum,
        default=ApplicationStatus.SAVED,
        server_default=ApplicationStatus.SAVED.value,
    )
    applied_date: Mapped[date | None] = mapped_column(Date)
    follow_up_date: Mapped[date | None] = mapped_column(Date)
    notes: Mapped[str | None] = mapped_column(Text)

    created_on: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    last_updated_on: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    cv_document: Mapped["CVDocument | None"] = relationship(lazy="raise")
    status_history: Mapped[list["StatusHistory"]] = relationship(
        back_populates="application",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="StatusHistory.changed_on",
        lazy="raise",
    )

    __table_args__ = (
        Index("ix_job_applications_user_id_status", "user_id", "status"),
        Index("ix_job_applications_follow_up_date", "follow_up_date"),
    )
