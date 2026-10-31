import io
import uuid
import zipfile

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import (
    CVLimitReachedError,
    FileTooLargeError,
    NotFoundError,
    UnsupportedFileTypeError,
)
from app.models.cv_document import CV_NAME_MAX_LENGTH, CVDocument, FileType
from app.repositories.cv_repository import CVRepository

MAX_CV_BYTES = 5 * 1024 * 1024  # 5 MB
MAX_CV_NAME_LENGTH = 255
MAX_CVS_PER_USER = 15

_PDF_MAGIC = b"%PDF-"
_ZIP_MAGIC = b"PK\x03\x04"


def detect_file_type(data: bytes) -> FileType:
    """Decide the type from the file's own bytes.

    The filename and the Content-Type header come from the client and can be
    anything, so they are ignored.
    """
    if data.startswith(_PDF_MAGIC):
        return FileType.PDF
    if data.startswith(_ZIP_MAGIC) and _is_docx(data):
        return FileType.DOCX
    raise UnsupportedFileTypeError()


def _is_docx(data: bytes) -> bool:
    # A .docx is a zip with word/document.xml inside. namelist() reads only the
    # zip's table of contents and decompresses nothing, so a zip bomb is harmless.
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            return "word/document.xml" in archive.namelist()
    except zipfile.BadZipFile:
        return False


def _choose_name(cv_name: str | None, filename: str | None) -> str:
    name = (cv_name or "").strip() or (filename or "").strip() or "Untitled CV"
    return name[:CV_NAME_MAX_LENGTH]


class CVService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.repo = CVRepository(session)

    async def list_cvs(self, user_id: uuid.UUID) -> list[CVDocument]:
        return await self.repo.list_for_user(user_id)

    async def upload_cv(
        self,
        user_id: uuid.UUID,
        data: bytes,
        filename: str | None,
        cv_name: str | None = None,
    ) -> CVDocument:
        if len(data) > MAX_CV_BYTES:
            raise FileTooLargeError()
        file_type = detect_file_type(data)

        if await self.repo.count_for_user(user_id) >= MAX_CVS_PER_USER:
            raise CVLimitReachedError(f"You can store at most {MAX_CVS_PER_USER} CVs")

        cv = CVDocument(
            user_id=user_id,
            cv_name=_choose_name(cv_name, filename),
            file_type=file_type,
            file_size=len(data),
            file_data=data,
        )
        self.repo.add(cv)
        await self.session.commit()
        # Load server-generated values. Named attributes only, so the 5 MB
        # file_data is not read back from the database.
        await self.session.refresh(cv, attribute_names=["cv_id", "uploaded_on"])
        return cv

    async def get_cv_with_data(self, user_id: uuid.UUID, cv_id: uuid.UUID) -> CVDocument:
        cv = await self.repo.get_for_user(cv_id, user_id, with_data=True)
        if cv is None:
            raise NotFoundError()
        return cv

    async def rename_cv(self, user_id: uuid.UUID, cv_id: uuid.UUID, cv_name: str) -> CVDocument:
        cv = await self.repo.get_for_user(cv_id, user_id)
        if cv is None:
            raise NotFoundError()
        cv.cv_name = cv_name
        await self.session.commit()
        return cv

    async def delete_cv(self, user_id: uuid.UUID, cv_id: uuid.UUID) -> None:
        deleted = await self.repo.delete_for_user(cv_id, user_id)
        if not deleted:
            raise NotFoundError()
        await self.session.commit()
