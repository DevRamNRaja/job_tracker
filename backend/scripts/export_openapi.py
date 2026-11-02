"""Write the API's OpenAPI schema to frontend/openapi.json.

The frontend generates its TypeScript types from this file, so it must match the code.
Backend CI runs this script and fails if the committed file is out of date.

Run from backend/:  uv run python -m scripts.export_openapi
No server or database needed: app.openapi() only reads the routes and schemas.
"""

import json
from pathlib import Path

from app.main import app

OUTPUT_PATH = Path(__file__).resolve().parents[2] / "frontend" / "openapi.json"


def main() -> None:
    schema = json.dumps(app.openapi(), indent=2) + "\n"
    # newline="\n": on Windows, text mode would otherwise write CRLF and differ from CI
    OUTPUT_PATH.write_text(schema, encoding="utf-8", newline="\n")
    print(f"Wrote {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
