"""WSGI endpoint for registration form submissions via email."""

from __future__ import annotations

import json
import os
import re
import smtplib
import sys
import uuid
from email.message import EmailMessage
from email.parser import BytesParser
from email.policy import default
from pathlib import Path
from typing import Callable

StartResponse = Callable[[str, list[tuple[str, str]]], object]
_MAX_REQUEST_BYTES = 6 * 1024 * 1024
_FIELD_LIMITS = {
    "name": 100,
    "gender": 20,
    "birthday": 20,
    "birthplace": 100,
    "region": 80,
    "zone": 80,
    "district": 80,
    "house": 30,
    "phone": 20,
    "identity": 64,
}
_REQUIRED_FIELDS = tuple(name for name in _FIELD_LIMITS if name != "house")
_EMAIL_TO = "nebiyuesa17@gmail.com"
_PHOTO_TYPES = {"image/jpeg", "image/png", "image/webp"}
_MAX_PHOTO_BYTES = 5 * 1024 * 1024
_SUBMISSIONS_DIR = Path(__file__).resolve().parent.parent / "submissions"
_ENV_FILE = Path(__file__).resolve().parents[2] / ".env"
_SMTP_ENV_VARS = {"SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD", "EMAIL_FROM"}


def _load_smtp_environment(env_file: Path = _ENV_FILE) -> None:
    if not env_file.exists():
        return

    for line_number, line in enumerate(
        env_file.read_text(encoding="utf-8").splitlines(),
        1,
    ):
        entry = line.strip()
        if not entry or entry.startswith("#"):
            continue
        if entry.startswith("export "):
            entry = entry[7:].lstrip()
        name, separator, value = entry.partition("=")
        name = name.strip()
        if not separator or name not in _SMTP_ENV_VARS:
            raise ValueError(f"Invalid SMTP setting in {env_file}:{line_number}")

        value = value.strip()
        if value[:1] in {"'", '"'}:
            if len(value) < 2 or value[-1] != value[0]:
                raise ValueError(f"Invalid quoted SMTP setting in {env_file}:{line_number}")
            value = value[1:-1]
        if not os.environ.get(name):
            os.environ[name] = value


_load_smtp_environment()


def _respond(
    start_response: StartResponse,
    status: str,
    data: dict[str, str | bool],
) -> list[bytes]:
    body = json.dumps(data).encode("utf-8")
    start_response(
        status,
        [
            ("Content-Type", "application/json; charset=utf-8"),
            ("Cache-Control", "no-store"),
            ("X-Content-Type-Options", "nosniff"),
            ("Content-Length", str(len(body))),
        ],
    )
    return [body]


def _parse_multipart(
    content_type: str,
    raw_body: bytes,
) -> tuple[dict[str, str], tuple[str, str, bytes] | None]:
    headers = (
        f"Content-Type: {content_type}\r\n"
        "MIME-Version: 1.0\r\n\r\n"
    ).encode("utf-8")
    message = BytesParser(policy=default).parsebytes(headers + raw_body)
    if not message.is_multipart():
        raise ValueError("Expected a multipart form")

    fields: dict[str, str] = {}
    photo: tuple[str, str, bytes] | None = None
    for part in message.iter_parts():
        name = part.get_param("name", header="content-disposition")
        if not name:
            continue
        filename = part.get_filename()
        payload = part.get_payload(decode=True)
        if filename:
            if name == "photo" and isinstance(payload, bytes):
                photo = (filename, part.get_content_type(), payload)
        elif isinstance(payload, bytes):
            fields[name] = payload.decode(
                part.get_content_charset() or "utf-8",
                "replace",
            ).strip()
    return fields, photo


def _format_submission(fields: dict[str, str], receipt: str) -> str:
    labels = {
        "name": "Full name",
        "gender": "Gender",
        "birthday": "Birth date",
        "birthplace": "Birthplace",
        "region": "Region",
        "zone": "Zone",
        "district": "District",
        "house": "House number",
        "phone": "Phone",
        "identity": "Passport / digital ID",
    }
    lines = [f"New registration submission\nReceipt: {receipt}", ""]
    lines.extend(f"{labels[name]}: {fields.get(name, '') or '-'}" for name in _FIELD_LIMITS)
    return "\n".join(lines)


def _smtp_configured() -> bool:
    """Return True only when SMTP credentials and a sender address are set."""
    smtp_user = os.environ.get("SMTP_USER", "")
    smtp_password = os.environ.get("SMTP_PASSWORD", "")
    email_from = os.environ.get("EMAIL_FROM", smtp_user)
    return bool(smtp_user and smtp_password and email_from)


def _safe_filename(filename: str) -> str:
    base = os.path.basename(filename or "")
    safe = "".join(c for c in base if c.isalnum() or c in ".-_")
    return safe or "attachment"


def _save_submission_locally(
    fields: dict[str, str],
    receipt: str,
    photo: tuple[str, str, bytes],
) -> None:
    """Persist a submission to work/submissions/ when email is not configured."""
    _SUBMISSIONS_DIR.mkdir(parents=True, exist_ok=True)
    record = {"receipt": receipt, "fields": fields}
    (_SUBMISSIONS_DIR / f"{receipt}.json").write_text(
        json.dumps(record, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    filename, content_type, payload = photo
    (_SUBMISSIONS_DIR / f"{receipt}_{_safe_filename(filename)}").write_bytes(payload)


def _send_email(
    fields: dict[str, str],
    receipt: str,
    photo: tuple[str, str, bytes],
) -> None:
    smtp_host = os.environ.get("SMTP_HOST", "smtp.gmail.com")
    smtp_port = int(os.environ.get("SMTP_PORT", "587"))
    smtp_user = os.environ.get("SMTP_USER", "")
    smtp_password = os.environ.get("SMTP_PASSWORD", "")
    email_from = os.environ.get("EMAIL_FROM", smtp_user)
    if not smtp_user or not smtp_password or not email_from:
        raise RuntimeError("Email delivery is not configured")

    message = EmailMessage()
    message["Subject"] = f"Registration submission - {receipt}"
    message["From"] = email_from
    message["To"] = _EMAIL_TO
    message.set_content(_format_submission(fields, receipt))
    filename, content_type, payload = photo
    maintype, subtype = content_type.split("/", 1)
    message.add_attachment(
        payload,
        maintype=maintype,
        subtype=subtype,
        filename=filename,
    )

    if smtp_port == 465:
        with smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=15) as smtp:
            smtp.login(smtp_user, smtp_password)
            smtp.send_message(message)
    else:
        with smtplib.SMTP(smtp_host, smtp_port, timeout=15) as smtp:
            smtp.ehlo()
            smtp.starttls()
            smtp.ehlo()
            smtp.login(smtp_user, smtp_password)
            smtp.send_message(message)


def application(environ: dict[str, object], start_response: StartResponse) -> list[bytes]:
    """Handle POST requests routed to a path ending in /mail-submit."""
    path = str(environ.get("PATH_INFO", "")).rstrip("/")
    if not path.endswith("/mail-submit"):
        return _respond(start_response, "404 Not Found", {"message": "Not found"})

    if environ.get("REQUEST_METHOD") != "POST":
        return _respond(
            start_response,
            "405 Method Not Allowed",
            {"message": "Method not allowed"},
        )

    content_type = str(environ.get("CONTENT_TYPE", "")).strip()
    if content_type.split(";", 1)[0].strip().lower() != "multipart/form-data":
        return _respond(
            start_response,
            "415 Unsupported Media Type",
            {"message": "Expected a multipart form"},
        )

    try:
        content_length = int(str(environ.get("CONTENT_LENGTH", "0")))
    except ValueError:
        content_length = 0
    if content_length <= 0 or content_length > _MAX_REQUEST_BYTES:
        return _respond(start_response, "400 Bad Request", {"message": "Invalid request"})

    request_stream = environ.get("wsgi.input")
    read_body = getattr(request_stream, "read", None)
    if not callable(read_body):
        return _respond(start_response, "400 Bad Request", {"message": "Invalid request"})

    try:
        raw_body = read_body(content_length)
        fields, photo = _parse_multipart(content_type, raw_body)
    except (UnicodeDecodeError, ValueError, TypeError):
        return _respond(start_response, "400 Bad Request", {"message": "Invalid multipart form"})

    cleaned = {
        name: fields.get(name, "").strip()[:limit]
        for name, limit in _FIELD_LIMITS.items()
    }
    if any(not cleaned[name] for name in _REQUIRED_FIELDS):
        return _respond(
            start_response,
            "400 Bad Request",
            {"message": "Required form fields are missing"},
        )
    if len(cleaned["name"]) < 2 or cleaned["gender"] not in {"ወንድ", "ሴት"}:
        return _respond(start_response, "400 Bad Request", {"message": "Invalid form values"})
    if not re.fullmatch(r"[0-9+ \-]{7,20}", cleaned["phone"]):
        return _respond(start_response, "400 Bad Request", {"message": "Invalid phone number"})
    if photo is None:
        return _respond(start_response, "400 Bad Request", {"message": "Photo is required"})

    filename, photo_type, photo_bytes = photo
    if photo_type not in _PHOTO_TYPES:
        return _respond(start_response, "400 Bad Request", {"message": "Invalid photo type"})
    if not photo_bytes or len(photo_bytes) > _MAX_PHOTO_BYTES:
        return _respond(start_response, "400 Bad Request", {"message": "Invalid photo size"})

    receipt = str(uuid.uuid4())
    delivered = False
    if _smtp_configured():
        try:
            _send_email(cleaned, receipt, (filename, photo_type, photo_bytes))
            print(f"Registration submission {receipt} delivered by email", file=sys.stderr)
            delivered = True
        except (RuntimeError, smtplib.SMTPException, OSError, ValueError) as error:
            print(
                f"Email delivery failed for {receipt}: {error}; falling back to local storage",
                file=sys.stderr,
            )
    if not delivered:
        try:
            _save_submission_locally(cleaned, receipt, (filename, photo_type, photo_bytes))
            print(f"Registration submission {receipt} saved locally", file=sys.stderr)
        except OSError as error:
            print(f"Local submission storage failed for {receipt}: {error}", file=sys.stderr)
            return _respond(
                start_response,
                "502 Bad Gateway",
                {"message": "Submission delivery failed. Check the server configuration."},
            )

    return _respond(start_response, "200 OK", {"ok": True, "receipt": receipt})
