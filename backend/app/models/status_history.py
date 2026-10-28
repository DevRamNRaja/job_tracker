import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base
from app.models.enums import ApplicationStatus, application_status_enum

if TYPE_CHECKING:
    from app.models.job_application import JobApplication

class StatusHistory(Base):
    __tablename__ = "status_history"

    history_id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.UUID)
    job_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("job_applications.job_id", ondelete="CASCADE"), index=True
    )
    old_status: Mapped[ApplicationStatus | None] = mapped_column(
        application_status_enum
    )
    new_status: Mapped[ApplicationStatus] = mapped_column(application_status_enum)
    changed_on: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    application: Mapped["JobApplication"] = relationship(
        back_populates="status_history", lazy="raise"
    )