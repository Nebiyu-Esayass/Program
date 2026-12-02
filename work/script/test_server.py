import io
import json
import os
import unittest
from unittest.mock import MagicMock, patch
from urllib.parse import urlencode

import server

_TEST_SMTP_USER = "contact@example.invalid"
_TEST_SMTP_PASSWORD = "test-only-not-a-real-secret"


class ContactEndpointTests(unittest.TestCase):
    def request(self, fields: dict[str, str]) -> tuple[str, dict[str, str], dict[str, str]]:
        body = urlencode(fields).encode("utf-8")
        environ = {
            "PATH_INFO": "/api/contact",
            "REQUEST_METHOD": "POST",
            "CONTENT_TYPE": "application/x-www-form-urlencoded",
            "CONTENT_LENGTH": str(len(body)),
            "wsgi.input": io.BytesIO(body),
        }
        response: dict[str, object] = {}

        def start_response(status: str, headers: list[tuple[str, str]]) -> None:
            response["status"] = status
            response["headers"] = dict(headers)

        result = b"".join(server.application(environ, start_response)).decode("utf-8")
        return str(response["status"]), response["headers"], json.loads(result)

    @patch.dict(os.environ, {"SMTP_USER": "", "SMTP_PASSWORD": ""})
    def test_missing_smtp_configuration_returns_service_error(self) -> None:
        status, _, payload = self.request(
            {"name": "Ada", "email": "ada@example.com", "message": "Hello"}
        )

        self.assertEqual(status, "503 Service Unavailable")
        self.assertIn("አልተዋቀረም", payload["error"])

    @patch.dict(
        os.environ,
        {"SMTP_USER": _TEST_SMTP_USER, "SMTP_PASSWORD": _TEST_SMTP_PASSWORD},
    )
    @patch("server.smtplib.SMTP_SSL")
    def test_valid_contact_is_emailed_to_configured_mailbox(
        self, smtp_ssl: MagicMock
    ) -> None:
        smtp = MagicMock()
        smtp_ssl.return_value.__enter__.return_value = smtp

        status, headers, payload = self.request(
            {
                "name": "Ada Lovelace",
                "email": "ada@example.com",
                "message": "Please contact me.",
            }
        )

        self.assertEqual(status, "200 OK")
        self.assertEqual(headers["Cache-Control"], "no-store")
        self.assertEqual(payload, {"message": "መልዕክትዎ ተልኳል።"})
        message = smtp.send_message.call_args.args[0]
        self.assertEqual(message["To"], _TEST_SMTP_USER)
        self.assertEqual(message["Reply-To"], "ada@example.com")
        self.assertIn("Please contact me.", message.get_content())
        smtp.login.assert_called_once_with(_TEST_SMTP_USER, _TEST_SMTP_PASSWORD)

    @patch("server.smtplib.SMTP_SSL")
    def test_rejects_fields_outside_contact_form(self, smtp_ssl: MagicMock) -> None:
        status, _, payload = self.request(
            {
                "name": "Ada",
                "email": "ada@example.com",
                "message": "Hello",
                "identity": "not-accepted",
            }
        )

        self.assertEqual(status, "400 Bad Request")
        self.assertIn("ያስገቡ", payload["error"])
        smtp_ssl.assert_not_called()

    @patch.dict(
        os.environ,
        {"SMTP_USER": _TEST_SMTP_USER, "SMTP_PASSWORD": _TEST_SMTP_PASSWORD},
    )
    @patch("server.smtplib.SMTP_SSL")
    def test_mail_failure_returns_error_without_success_fallback(
        self, smtp_ssl: MagicMock
    ) -> None:
        smtp_ssl.side_effect = OSError("mail server unavailable")

        status, _, payload = self.request(
            {"name": "Ada", "email": "ada@example.com", "message": "Hello"}
        )

        self.assertEqual(status, "502 Bad Gateway")
        self.assertIn("አልተቻለም", payload["error"])

    @patch.dict(
        os.environ,
        {"SMTP_USER": _TEST_SMTP_USER, "SMTP_PASSWORD": _TEST_SMTP_PASSWORD},
    )
    @patch("server.smtplib.SMTP_SSL")
    def test_smtp_test_sends_fixed_email_to_configured_mailbox(
        self, smtp_ssl: MagicMock
    ) -> None:
        smtp = MagicMock()
        smtp_ssl.return_value.__enter__.return_value = smtp

        server.send_smtp_test()

        message = smtp.send_message.call_args.args[0]
        self.assertEqual(message["To"], _TEST_SMTP_USER)
        self.assertEqual(message["Subject"], "SMTP configuration test")
        self.assertNotIn("Name:", message.get_content())
        smtp.login.assert_called_once_with(_TEST_SMTP_USER, _TEST_SMTP_PASSWORD)

    @patch.dict(os.environ, {"SMTP_USER": "", "SMTP_PASSWORD": ""})
    @patch("server.smtplib.SMTP_SSL")
    def test_smtp_test_requires_server_credentials(
        self, smtp_ssl: MagicMock
    ) -> None:
        with self.assertRaisesRegex(RuntimeError, "SMTP_USER and SMTP_PASSWORD"):
            server.send_smtp_test()
        smtp_ssl.assert_not_called()


if __name__ == "__main__":
    unittest.main()
