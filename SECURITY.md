# Security Policy

SecureBank is a portfolio project and does not handle real money. Security is still treated as a first-class concern.

## Reporting a vulnerability

If you find a security issue, please **do not open a public issue**. Use GitHub's
[private vulnerability reporting](https://github.com/SHASHWATPANDEYOFFCOG/securebank/security/advisories/new)
instead, with steps to reproduce and the impact you expect.

You can expect an acknowledgement within a few days.

## Security practices in this project

- Passwords hashed with BCrypt; never logged or returned by the API
- Stateless JWT authentication with signature and expiry validation
- Authorisation enforced in the service layer, not only in the UI
- All secrets supplied through environment variables
- Bean Validation on every request DTO
- Optimistic locking on balances to prevent double-spending
- Audit log for logins, failed logins, transfers, freezes and admin actions
- Account numbers and holder names masked wherever the full value is not needed
- Clickjacking protection and a CORS allow-list
- Automated dependency updates through Dependabot
