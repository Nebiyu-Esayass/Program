"""WSGI endpoint for anonymous Telegram receipt notifications."""

from __future__ import annotations

import json
import os
import re
import sys
from typing import Callable
from urllib.error import URLError
from urllib.request import Request, urlopen

StartResponse = Callable[[str, list[tuple[str, str]]], object]
_RECEIPT_PATTERN = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$",
    re.IGNORECASE,
)
_TOKEN_PATTERN = re.compile(r"^\d+:[A-Za-z0-9_-]+$")
_CHAT_ID_PATTERN = re.compile(r"^-?\d+$")
_MAX_REQUEST_BYTES = 1024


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


def application(environ: dict[str, object], start_response: StartResponse) -> list[bytes]:
    """Handle POST requests routed to a path ending in /telegram-submit."""
    path = str(environ.get("PATH_INFO", "")).rstrip("/")
    if not path.endswith("/telegram-submit"):
        return _respond(start_response, "404 Not Found", {"message": "Not found"})

    if environ.get("REQUEST_METHOD") != "POST":
        return _respond(
            start_response,
            "405 Method Not Allowed",
            {"message": "Method not allowed"},
        )

    if str(environ.get("CONTENT_TYPE", "")).split(";", 1)[0].strip().lower() != "application/json":
        return _respond(
            start_response,
            "415 Unsupported Media Type",
            {"message": "Expected a JSON request"},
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
        body = json.loads(raw_body)
    except (UnicodeDecodeError, json.JSONDecodeError, TypeError):
        return _respond(start_response, "400 Bad Request", {"message": "Invalid JSON"})

    if not isinstance(body, dict) or set(body) != {"receipt"}:
        return _respond(start_response, "400 Bad Request", {"message": "Invalid request"})

    receipt = body.get("receipt")
    if not isinstance(receipt, str) or not _RECEIPT_PATTERN.fullmatch(receipt):
        return _respond(
            start_response,
            "400 Bad Request",
            {"message": "Invalid confirmation receipt"},
        )

    token = os.environ.get("TELEGRAM_BOT_TOKEN", "")
    chat_id = os.environ.get("TELEGRAM_CHAT_ID", "8377236518")
    if not _TOKEN_PATTERN.fullmatch(token) or not _CHAT_ID_PATTERN.fullmatch(chat_id):
        return _respond(
            start_response,
            "500 Internal Server Error",
            {"message": "Telegram delivery is not configured"},
        )

    text = (
        "New anonymous demo submission\n"
        f"Receipt: {receipt}\n"
        "Status: Confirmation only"
    )
    payload = json.dumps({"chat_id": chat_id, "text": text}).encode("utf-8")
    request = Request(
        f"https://api.telegram.org/bot{token}/sendMessage",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    try:
        with urlopen(request, timeout=10) as response:
            telegram_result = json.loads(response.read(64 * 1024))
    except (URLError, TimeoutError, OSError, json.JSONDecodeError):
        print("Telegram receipt delivery failed.", file=sys.stderr)
        return _respond(
            start_response,
            "502 Bad Gateway",
            {"message": "Telegram delivery failed"},
        )

    if not isinstance(telegram_result, dict) or telegram_result.get("ok") is not True:
        return _respond(
            start_response,
            "502 Bad Gateway",
            {"message": "Telegram delivery failed"},
        )

    return _respond(start_response, "200 OK", {"ok": True, "receipt": receipt})
