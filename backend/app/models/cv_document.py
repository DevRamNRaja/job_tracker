import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, LargeBinary, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base
from app.models.enums import FileType, file_type_enum

CV_NAME_MAX_LENGTH = 100


class CVDocument(Base):
    __tablename__ = "cv_documents"

    cv_id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.user_id", ondelete="CASCADE"), index=True
    )
    cv_name: Mapped[str] = mapped_column(String(CV_NAME_MAX_LENGTH))
    file_type: Mapped[FileType] = mapped_column(file_type_enum)
    file_size: Mapped[int] = mapped_column(Integer)
    file_data: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)
    uploaded_on: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
