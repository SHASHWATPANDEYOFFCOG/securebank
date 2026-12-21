# Contributing to SecureBank

Thanks for your interest in improving SecureBank. This guide covers local setup, the checks every change must pass, and the conventions the codebase follows.

## Local setup

```bash
# Backend: Java 17 (Maven is bundled through the wrapper)
cd backend
./mvnw spring-boot:run -Dspring-boot.run.profiles=dev     # in-memory H2, demo data seeded

# Frontend: Node 20+
cd frontend
npm install
npm start                                                  # http://localhost:4200
```

## Before you open a pull request

| Check | Command |
|-------|---------|
| Backend tests + coverage gate (70% on services and Scam Shield) | `cd backend && ./mvnw verify` |
| Frontend unit tests | `cd frontend && npm test -- --watch=false --browsers=ChromeHeadless` |
| Production build with no warnings | `cd frontend && npx ng build` |
| Browser end-to-end suite (fresh dev backend + `npm start`) | `cd frontend && npm run e2e` |

## Conventions

- **Money is always `BigDecimal`**, scaled to 2 decimal places. Never `double`.
- **Ownership is checked in the service layer.** The UI and route guards are conveniences, not security.
- **Scam Shield decides on the server.** The frontend renders the verdict and never scores a transfer itself.
- **New fraud signal?** Add a `FraudRule` `@Component` in `fraud/rules`, put its weight in `application.yml`, and add a test that triggers it and one that doesn't. `RiskEngine` picks it up automatically.
- **Audit sensitive actions** with `AuditService.log(...)`. The listener writes after commit.
- **Errors** extend `BusinessException` so they map to the standard `{ timestamp, status, error, message, path }` shape.
- **Frontend:** standalone components, signals, `OnPush`, design tokens from `styles.scss`, and an icon + text for every status (never colour alone).
- **Commits:** short imperative subject (`Add velocity rule window setting`), with a body explaining why when it isn't obvious.

## Reporting security issues

Please don't open a public issue. See [SECURITY.md](SECURITY.md).
