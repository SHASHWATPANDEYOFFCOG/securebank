# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-12-22

### Added
- **Core banking:** registration and JWT sign-in, savings and current accounts, payees, atomic fund transfers with optimistic locking and a configurable daily limit, filterable transaction history and PDF statements.
- **Scam Shield** real-time fraud prevention, scored before any money moves:
  - Seven pluggable fraud rules: new payee, amount spike, velocity, odd hours, balance drain, recent security change, flagged receiver.
  - Medium risk: step-up confirmation with plain-language reasons and scam tips.
  - High risk: a 30-minute cooling-off hold with funds reserved, customer cancellation and scheduled release.
  - Transfers to confirmed mule accounts are blocked outright.
  - Community scam reports: three different reporters flag an account automatically.
  - A scheduled mule-detection job flags fan-in / fast-out accounts.
  - Panic Freeze freezes every account and cancels pending payments; lifting it requires the password.
- **Admin back office:** overview, users, accounts with freeze/unfreeze, all transactions with risk scores, a fraud dashboard, held-transfer and flag review queues, scam reports, mule detection and audit logs.
- **Angular 20 frontend:** dark design system, responsive from 1440px to 360px, accessible risk communication, lazy-loaded routes.
- **Quality:** 105 backend tests with 93% service coverage, 27 Angular unit tests and a 40-check browser end-to-end suite.
- **Delivery:** multi-stage Dockerfiles, an nginx reverse proxy, Docker Compose with PostgreSQL, Dependabot, and the Maven wrapper.

[1.0.0]: https://github.com/SHASHWATPANDEYOFFCOG/securebank/releases/tag/v1.0.0
