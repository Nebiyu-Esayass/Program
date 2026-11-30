"""Development server for the non-collecting registration UI demo."""

from __future__ import annotations

import hashlib
import mimetypes
import os
from pathlib import Path
from typing import Callable
from wsgiref.simple_server import make_server

StartResponse = Callable[[str, list[tuple[str, str]]], object]
_WORK_DIR = Path(__file__).resolve().parent.parent
_STATIC_FILES = {
    "/": "index.html",
    "/index.html": "index.html",
    "/Style/styles.css": "Style/styles.css",
    "/Javascript/script.js": "Javascript/script.js",
}


def application(environ: dict[str, object], start_response: StartResponse) -> list[bytes]:
    path = str(environ.get("PATH_INFO", ""))
    method = str(environ.get("REQUEST_METHOD", ""))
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
        for candidate in if_none_match.split(",")
    ):
        start_response("304 Not Modified", headers[1:])
        return []

    headers.append(("Content-Length", str(len(content))))
    start_response(
        "200 OK",
        headers,
    )
    return [b"" if method == "HEAD" else content]


if __name__ == "__main__":
    host = os.environ.get("HOST", "127.0.0.1")
    port = int(os.environ.get("PORT", "8000"))
    with make_server(host, port, application) as server:
        print(f"Serving on http://{host}:{port}")
        server.serve_forever()
