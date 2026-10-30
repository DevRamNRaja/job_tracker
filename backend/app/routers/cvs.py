import re
import uuid
from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, File, Form, Response, UploadFile, status

from app.core.dependencies import CurrentUser, CVServiceDep
from app.models import FileType
from app.models.cv_document import CV_NAME_MAX_LENGTH
from app.schemas.cv import CVRead, CVRename
from app.services.cv_service import MAX_CV_BYTES

router = APIRouter(prefix="/cvs", tags=["cvs"])

_READ_CHUNK = 64 * 1024

_MEDIA_TYPES = {
    FileType.PDF: "application/pdf",
    FileType.DOCX: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}
_EXTENSIONS = {FileType.PDF: ".pdf", FileType.DOCX: ".docx"}


async def _read_upload(file: UploadFile, max_bytes: int) -> bytes:
    """Read at most max_bytes + 1 bytes, so the service can tell 'too big'
    without us holding an unlimited amount in memory."""
    chunks: list[bytes] = []
    total = 0
    while total <= max_bytes:
        chunk = await file.read(_READ_CHUNK)
        if not chunk:
            break
        chunks.append(chunk)
        total += len(chunk)
    return b"".join(chunks)


def _content_disposition(cv_name: str, file_type: FileType) -> str:
    extension = _EXTENSIONS[file_type]
    filename = cv_name if cv_name.lower().endswith(extension) else cv_name + extension
    # Plain ASCII fallback for old clients. Replaces every character that is NOT
    # safe (note the ^), which removes quotes and CR/LF and blocks header injection.
    fallback = re.sub(r"[^A-Za-z0-9._ -]", "_", filename)
    # filename* carries the real (possibly non-ASCII) name, e.g. "Lebenslauf_Müller.pdf".
    return f"attachment; filename=\"{fallback}\"; filename*=UTF-8''{quote(filename)}"


@router.get("", response_model=list[CVRead])
async def list_cvs(user: CurrentUser, service: CVServiceDep):
    return await service.list_cvs(user.user_id)


@router.post("", response_model=CVRead, status_code=status.HTTP_201_CREATED)
async def upload_cv(
    user: CurrentUser,
    service: CVServiceDep,
    file: Annotated[UploadFile, File()],
    cv_name: Annotated[str | None, Form(max_length=CV_NAME_MAX_LENGTH)] = None,
):
    data = await _read_upload(file, MAX_CV_BYTES)
    return await service.upload_cv(user.user_id, data, file.filename, cv_name)


@router.get("/{cv_id}/download")
async def download_cv(cv_id: uuid.UUID, user: CurrentUser, service: CVServiceDep) -> Response:
    cv = await service.get_cv_with_data(user.user_id, cv_id)
    return Response(
        content=cv.file_data,
        media_type=_MEDIA_TYPES[cv.file_type],
        headers={
            "Content-Disposition": _content_disposition(cv.cv_name, cv.file_type),
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.patch("/{cv_id}", response_model=CVRead)
async def rename_cv(cv_id: uuid.UUID, body: CVRename, user: CurrentUser, service: CVServiceDep):
    return await service.rename_cv(user.user_id, cv_id, body.cv_name)


@router.delete("/{cv_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_cv(cv_id: uuid.UUID, user: CurrentUser, service: CVServiceDep) -> None:
    await service.delete_cv(user.user_id, cv_id)
