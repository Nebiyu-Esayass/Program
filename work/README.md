# Program
my chanal

## Registration email setup

The registration form sends submissions and photo attachments through Gmail
SMTP. The server reads SMTP settings from its environment or from a `.env` file
in the repository root. Start local setup by copying `.env.example` to `.env`
and replacing the example sender and password with your own credentials. The
`.env` file is ignored by Git; do not put credentials in the HTML form or
commit them to the repository.

Required environment variables:

- `SMTP_USER`: Gmail address used to send the registration emails.
- `SMTP_PASSWORD`: a Google app password for that account, not its regular
  password.

Optional variables:

- `EMAIL_FROM`: sender address; defaults to `SMTP_USER`.
- `SMTP_HOST`: defaults to `smtp.gmail.com`.
- `SMTP_PORT`: defaults to `587` (STARTTLS); use `465` for SSL.

Use a Google app password for `SMTP_PASSWORD`, not the account's regular
password. For hosted deployments, set the required variables in the hosting
environment's secret settings. For local development, configure `.env` or set
the variables in the terminal session before starting the server with
`python work/script/server.py`. Environment variables take precedence over
values in `.env`; restart the server after changing either source.
