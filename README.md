# Program
my chanal

## Registration email setup

The registration form sends submissions and photo attachments through Gmail
SMTP. Configure the sender credentials in the server environment; do not put
them in the HTML form or commit them to the repository.

Required environment variables:

- `SMTP_USER`: Gmail address used to send the registration emails.
- `SMTP_PASSWORD`: a Google app password for that account, not its regular
  password.

Optional variables:

- `EMAIL_FROM`: sender address; defaults to `SMTP_USER`.
- `SMTP_HOST`: defaults to `smtp.gmail.com`.
- `SMTP_PORT`: defaults to `587` (STARTTLS); use `465` for SSL.

Set the required variables in your hosting environment's secret settings, then
start the server with `python work/script/server.py`. For local development, set them
in the terminal session before starting the server. Never add real credentials
to this file.
