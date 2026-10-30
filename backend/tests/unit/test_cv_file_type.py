import io
import zipfile

import pytest

from app.core.exceptions import UnsupportedFileTypeError
from app.models.cv_document import FileType
from app.routers.cvs import _content_disposition
from app.services.cv_service import detect_file_type


def _zip(names: list[str]) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        for name in names:
            archive.writestr(name, "x")
    return buffer.getvalue()


def test_pdf_detected():
    assert detect_file_type(b"%PDF-1.4 rest") is FileType.PDF


def test_docx_detected():
    assert detect_file_type(_zip(["word/document.xml"])) is FileType.DOCX


@pytest.mark.parametrize(
    "data",
    [b"", b"hello", b"PK\x03\x04broken-zip", _zip(["xl/workbook.xml"])],
    ids=["empty", "text", "broken-zip", "xlsx"],
)
def test_other_files_rejected(data: bytes):
    with pytest.raises(UnsupportedFileTypeError):
        detect_file_type(data)


def test_content_disposition_fallback_is_safe():
    # A name with quotes and a line break must not be able to add a new header.
    header = _content_disposition('my "cv"\r\nX-Evil: 1', FileType.PDF)

    assert "\r" not in header and "\n" not in header
    # Safe characters (letters, spaces, -) are kept; everything else becomes "_".
    assert 'filename="my _cv___X-Evil_ 1.pdf"' in header


def test_content_disposition_keeps_real_name_encoded():
    header = _content_disposition("Lebenslauf Müller", FileType.PDF)
    assert "filename*=UTF-8''Lebenslauf%20M%C3%BCller.pdf" in header
