"""Development server and email-only contact form endpoint."""

from __future__ import annotations

import argparse
import hashlib
import json
import mimetypes
import os
import re
import smtplib
import ssl
import sys
from email.message import EmailMessage
from pathlib import Path
from typing import BinaryIO, Callable, cast
from urllib.parse import parse_qs
from wsgiref.simple_server import make_server

StartResponse = Callable[[str, list[tuple[str, str]]], object]
_WORK_DIR = Path(__file__).resolve().parent.parent
_STATIC_FILES = {
    "/": "index.html",
    "/index.html": "index.html",
    "/Style/styles.css": "Style/styles.css",
    "/Javascript/script.js": "Javascript/script.js",
}
_MAX_REQUEST_BYTES = 8192
_EMAIL_PATTERN = re.compile(
    r"[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@"
    r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?"
    r"(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+\Z"
)


def _json_response(
    start_response: StartResponse,
    status: str,
    payload: dict[str, str],
    extra_headers: list[tuple[str, str]] | None = None,
) -> list[bytes]:
    body = json.dumps(payload).encode("utf-8")
    headers = [
        ("Content-Type", "application/json; charset=utf-8"),
        ("Content-Length", str(len(body))),
        ("Cache-Control", "no-store"),
        ("X-Content-Type-Options", "nosniff"),
    ]
    headers.extend(extra_headers or [])
    start_response(
        status,
        headers,
    )
    return [body]


def _parse_contact(environ: dict[str, object]) -> tuple[str, str, str] | None:
    if str(environ.get("CONTENT_TYPE", "")).split(";", 1)[0].strip().lower() != (
        "application/x-www-form-urlencoded"
    ):
        return None

    try:
        content_length = int(str(environ.get("CONTENT_LENGTH", "")))
    except ValueError:
        return None
    if content_length < 0 or content_length > _MAX_REQUEST_BYTES:
        return None

    request_stream = cast(BinaryIO, environ.get("wsgi.input"))
    try:
        raw_body = request_stream.read(content_length)
        fields = parse_qs(
            raw_body.decode("utf-8"),
            keep_blank_values=True,
            max_num_fields=3,
            strict_parsing=True,
        )
    except (AttributeError, UnicodeDecodeError, ValueError):
        return None

    if set(fields) != {"name", "email", "message"} or any(
        len(values) != 1 for values in fields.values()
    ):
        return None

    name = fields["name"][0].strip()
    email = fields["email"][0].strip()
    message = fields["message"][0].strip()
    if (
        not 2 <= len(name) <= 80
        or any(not character.isprintable() for character in name)
        or not 1 <= len(message) <= 2000
        or any(
            not character.isprintable() and character not in "\r\n"
            for character in message
        )
        or len(email) > 254
        or not _EMAIL_PATTERN.fullmatch(email)
    ):
        return None
    return name, email, message


def _send_contact(
    name: str,
    sender_email: str,
    body: str,
    smtp_user: str,
    smtp_password: str,
) -> None:
    email = EmailMessage()
    email["Subject"] = "New contact form message"
    email["From"] = smtp_user
    email["To"] = smtp_user
    email["Reply-To"] = sender_email
    email.set_content(f"Name: {name}\nEmail: {sender_email}\n\n{body}")

    _send_email(email, smtp_user, smtp_password)


def _send_email(email: EmailMessage, smtp_user: str, smtp_password: str) -> None:
    with smtplib.SMTP_SSL(
        "smtp.gmail.com",
        465,
        context=ssl.create_default_context(),
        timeout=10,
    ) as smtp:
        smtp.login(smtp_user, smtp_password)
        smtp.send_message(email)


def _smtp_credentials() -> tuple[str, str] | None:
    smtp_user = os.environ.get("SMTP_USER", "").strip()
    smtp_password = os.environ.get("SMTP_PASSWORD", "").strip()
    if not smtp_user or not smtp_password or not _EMAIL_PATTERN.fullmatch(smtp_user):
        return None
    return smtp_user, smtp_password


def send_smtp_test() -> None:
    credentials = _smtp_credentials()
    if credentials is None:
        raise RuntimeError(
            "Set a valid SMTP_USER and SMTP_PASSWORD in the server environment."
        )

    smtp_user, smtp_password = credentials
    test_email = EmailMessage()
    test_email["Subject"] = "SMTP configuration test"
    test_email["From"] = smtp_user
    test_email["To"] = smtp_user
    test_email.set_content(
        "This test message confirms that the contact form SMTP settings work. "
        "No contact form data is included."
    )
    try:
        _send_email(test_email, smtp_user, smtp_password)
    except (OSError, smtplib.SMTPException):
        raise RuntimeError(
            "SMTP test failed. Check the Gmail app password and server network."
        ) from None


def _handle_contact(
    environ: dict[str, object], start_response: StartResponse
) -> list[bytes]:
    contact = _parse_contact(environ)
    if contact is None:
        return _json_response(
            start_response,
            "400 Bad Request",
            {"error": "እባክዎ ስም፣ ትክክለኛ ኢሜይል እና መልዕክት ያስገቡ።"},
        )

    credentials = _smtp_credentials()
    if credentials is None:
        return _json_response(
            start_response,
            "503 Service Unavailable",
            {"error": "የኢሜይል መላኪያው በሰርቨሩ ላይ አልተዋቀረም።"},
        )

    smtp_user, smtp_password = credentials
    try:
        _send_contact(*contact, smtp_user, smtp_password)
    except (OSError, smtplib.SMTPException):
        return _json_response(
            start_response,
            "502 Bad Gateway",
            {"error": "መልዕክቱን መላክ አልተቻለም። እባክዎ ቆይተው እንደገና ይሞክሩ።"},
        )

    return _json_response(start_response, "200 OK", {"message": "መልዕክትዎ ተልኳል።"})


def application(environ: dict[str, object], start_response: StartResponse) -> list[bytes]:
    path = str(environ.get("PATH_INFO", ""))
    method = str(environ.get("REQUEST_METHOD", ""))

    if path == "/api/contact":
        if method != "POST":
            return _json_response(
                start_response,
                "405 Method Not Allowed",
                {"error": "ይህ የመጠየቂያ ዘዴ አይደገፍም።"},
                [("Allow", "POST")],
            )
        return _handle_contact(environ, start_response)

    if method not in {"GET", "HEAD"}:
        body = b"Method not allowed"
        start_response(
            "405 Method Not Allowed",
            [
                ("Content-Type", "text/plain; charset=utf-8"),
                ("Content-Length", str(len(body))),
                ("Allow", "GET, HEAD"),
            ],
        )
        return [body]

    filename = _STATIC_FILES.get(path)
    if filename is None:
        body = b"Not found"
        start_response(
            "404 Not Found",
            [
                ("Content-Type", "text/plain; charset=utf-8"),
                ("Content-Length", str(len(body))),
            ],
        )
        return [body]

    content = (_WORK_DIR / filename).read_bytes()
    content_type = mimetypes.guess_type(filename)[0] or "application/octet-stream"
    etag = f'"{hashlib.sha256(content).hexdigest()}"'
    headers = [
        ("Content-Type", f"{content_type}; charset=utf-8"),
        ("Cache-Control", "no-cache"),
        ("ETag", etag),
        ("X-Content-Type-Options", "nosniff"),
    ]

    if_none_match = environ.get("HTTP_IF_NONE_MATCH")
    if if_none_match and any(
        candidate.strip() in {etag, "*"}
        for candidate in str(if_none_match).split(",")
    ):
        start_response("304 Not Modified", headers[1:])
        return []

    headers.append(("Content-Length", str(len(content))))
    start_response("200 OK", headers)
    return [b"" if method == "HEAD" else content]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run the contact form server.")
    parser.add_argument(
        "--test-smtp",
        action="store_true",
        help="send a test email to SMTP_USER and exit",
    )
    args = parser.parse_args()

    if args.test_smtp:
        try:
            send_smtp_test()
        except RuntimeError as error:
            print(f"SMTP test failed: {error}", file=sys.stderr)
            raise SystemExit(1) from None
        print("SMTP test email sent to the configured mailbox.")
    else:
        host = os.environ.get("HOST", "127.0.0.1")
        port = int(os.environ.get("PORT", "8000"))
        with make_server(host, port, application) as server:
            print(f"Serving on http://{host}:{port}")
            server.serve_forever()
