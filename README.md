# SecureBank

**A digital banking platform with Scam Shield: real-time fraud prevention that stops a scam transfer *before* the money leaves the account.**

![Java](https://img.shields.io/badge/Java-17-007396?logo=openjdk&logoColor=white)
![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.x-6DB33F?logo=springboot&logoColor=white)
![Angular](https://img.shields.io/badge/Angular-17%2B-DD0031?logo=angular&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-blue)

> **Status: in active development.** The repository is being built in phases; see the [Roadmap](#roadmap) for what is done and what comes next.

---

## Table of contents

- [The problem](#the-problem)
- [The answer: Scam Shield](#the-answer-scam-shield)
- [Features](#features)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Demo credentials](#demo-credentials)
- [API reference](#api-reference)
- [Key design decisions](#key-design-decisions)
- [Testing](#testing)
- [Project structure](#project-structure)
- [Screenshots](#screenshots)
- [Roadmap](#roadmap)
- [License](#license)

---

## The problem

Digital payment scams are one of the biggest problems in Indian banking today:

- **"Digital arrest" calls**, where fraudsters pose as police or customs officers
- **Fake job and investment offers** that ask for "registration fees" or "deposits"
- **KYC-update scams** that pressure the victim into acting immediately
- **Money mule accounts** that receive stolen money and move it out within minutes

Once a victim presses **Send**, the money is usually gone. Transfers settle instantly, and banks only investigate after a complaint, by which time the funds have passed through several mule accounts.

## The answer: Scam Shield

Scam Shield is a fraud-prevention layer that sits **inside** the transfer flow. It stops a scam **before** any money is debited, and stays invisible for normal, safe transfers.

| # | Capability | What it does |
|---|-----------|--------------|
| 1 | **Real-time risk scoring** | Scores every transfer from 0 to 100 using the customer's own behaviour |
| 2 | **Plain-language explanations** | *"You have never sent money to this person, and this is 6x your usual amount."* |
| 3 | **Cooling-off hold** | High-risk transfers wait for 30 minutes, and the customer can cancel at any time. Scammers rely on panic and urgency, and the hold takes that away. |
| 4 | **Mule detection** | Combines community scam reports with fan-in / fast-out money-flow patterns |
| 5 | **Panic Freeze** | One tap freezes every account, cancels pending holds and shows the 1930 cyber-crime helpline |

### How a transfer is decided

```mermaid
flowchart TD
    A[Customer submits transfer] --> B{Basic validation<br/>balance, limits, ownership,<br/>account status}
    B -- fails --> X[Rejected with clear error]
    B -- passes --> C{Receiver is a<br/>CONFIRMED mule?}
    C -- yes --> BLK[BLOCKED<br/>no money moves]
    C -- no --> D[RiskEngine evaluates<br/>all FraudRule strategies]
    D --> E[Score = sum of rule weights<br/>capped at 100]
    E --> F{Risk level}
    F -- "LOW (< 30)" --> L[Transfer completes instantly]
    F -- "MEDIUM (30-69)" --> M[202 Accepted<br/>warning with reasons]
    M --> M2{Customer confirms<br/>'I know this person'?}
    M2 -- yes --> L
    M2 -- no --> CX[Cancelled by customer]
    F -- "HIGH (>= 70)" --> H[Cooling-off hold<br/>funds reserved, not sent]
    H --> H2{Within hold window}
    H2 -- customer cancels --> CX2[Cancelled<br/>scam prevented, funds returned]
    H2 -- hold expires --> REL[Scheduler releases transfer]
    D -.-> RA[(RiskAssessment saved<br/>for every transfer)]
```

### Fraud rules

Each rule is an independent Spring `@Component` implementing a `FraudRule` interface (Strategy pattern). Weights are configurable in `application.yml`.

| Code | Triggers when | Reason shown to the customer |
|------|---------------|------------------------------|
| `NEW_PAYEE` | First transfer to this payee, or payee added less than 24 hours ago | "This is your first payment to this person." |
| `AMOUNT_SPIKE` | Amount is more than 3x the customer's 90-day average transfer | "This is 6x more than you usually send." |
| `VELOCITY` | More than 3 transfers in 10 minutes | "You've made several transfers in a few minutes." |
| `ODD_HOURS` | Between 12 AM and 5 AM in the customer's time zone | "Transfers at this hour are often linked to scams." |
| `BALANCE_DRAIN` | Transfer empties more than 80% of the balance | "This will empty most of your account." |
| `RECENT_SECURITY_CHANGE` | Password changed in the last 24 hours | "Your password was changed recently." |
| `FLAGGED_RECEIVER` | Receiver has an open community-report or mule flag | "Other users have reported this account for scams." |

**Risk levels:** `LOW` below 30 · `MEDIUM` 30 to 69 · `HIGH` 70 and above.

---

## Features

### Core banking
- **Authentication:** registration and login with JWT, BCrypt password hashing and role-based access (`CUSTOMER`, `ADMIN`)
- **Accounts:** open savings and current accounts with auto-generated 12-digit account numbers. Ownership is enforced in the service layer, not just the UI.
- **Fund transfers:** atomic debit and credit with `@Transactional`, a configurable daily limit, optimistic locking against double-spending, and a transaction record for every attempt, successful or not
- **Transaction history:** paginated and sortable, with filters for date range, type and amount, plus PDF statement download
- **Admin panel:** users, accounts, freeze and unfreeze, and audit logs
- **Audit logging:** logins, failed logins, transfers, account changes and freezes, recorded through events so business code stays clean

### Scam Shield
- **Payees with name confirmation:** the customer sees the masked verified holder name (`R****h K****r`) before saving a payee
- **Real-time risk engine:** seven pluggable fraud rules, run before any debit
- **Step-up confirmation:** medium-risk transfers need an explicit "I know this person" confirmation
- **Cooling-off holds:** high-risk transfers are held with a live countdown and a Cancel button
- **Community scam reports:** 3 or more reports from different users create a flag automatically
- **Mule detection job:** flags accounts that receive money from 5 or more senders in 24 hours and send out 80% or more of it within 2 hours
- **Panic Freeze:** one tap freezes every account and cancels pending holds
- **Admin fraud dashboard:** amount protected, scams prevented, top triggered rules, and a review queue

---

## Architecture

```mermaid
flowchart LR
    subgraph Client
        UI[Angular 17 SPA<br/>standalone components<br/>Angular Material]
        INT[HTTP interceptor<br/>attaches JWT]
        UI --> INT
    end

    subgraph Backend[Spring Boot 3]
        F[JwtAuthenticationFilter]
        CTRL[REST controllers]
        SVC[Services]
        RE[Scam Shield<br/>RiskEngine + FraudRules]
        SCH[Schedulers<br/>hold release, mule detection]
        EVT[Audit event listener]
        REPO[Spring Data JPA]
        F --> CTRL --> SVC
        SVC --> RE
        SVC --> REPO
        SVC -. publishes .-> EVT
        SCH --> SVC
        EVT --> REPO
    end

    DB[(PostgreSQL)]

    INT -- "HTTPS + Bearer token" --> F
    REPO --> DB
```

---

## Tech stack

| Layer | Technology |
|-------|-----------|
| Backend | Java 17, Spring Boot 3 (Web, Data JPA, Security, Validation), JJWT, Lombok, MapStruct |
| Database | PostgreSQL (H2 for tests) |
| API docs | springdoc-openapi (Swagger UI) |
| PDF | OpenPDF |
| Frontend | Angular 17+ standalone components, Angular Material, Reactive Forms, RxJS |
| Testing | JUnit 5, Mockito, Spring Boot Test, JaCoCo, Jasmine/Karma |
| DevOps | Docker, Docker Compose, GitHub Actions |

---

## Getting started

### Prerequisites

- Docker and Docker Compose, **or**
- Java 17+, Maven 3.9+, Node 20+, and PostgreSQL 16 for local development

### Run everything with Docker

```bash
git clone https://github.com/SHASHWATPANDEYOFFCOG/securebank.git
cd securebank
cp .env.example .env        # then set a strong JWT_SECRET
docker compose up --build
```

| Service | URL |
|---------|-----|
| Frontend | http://localhost:4200 |
| Backend API | http://localhost:8080/api |
| Swagger UI | http://localhost:8080/swagger-ui.html |

### Run locally without Docker

```bash
# Backend
cd backend
mvn spring-boot:run

# Frontend (in a second terminal)
cd frontend
npm install
npm start
```

### Environment variables

All secrets come from environment variables, never from code. See [`.env.example`](.env.example).

| Variable | Purpose |
|----------|---------|
| `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` | PostgreSQL connection |
| `JWT_SECRET` | HMAC signing key (at least 256 bits, Base64) |
| `JWT_EXPIRATION_MS` | Access-token lifetime |
| `CORS_ALLOWED_ORIGINS` | Angular origin(s) |

---

## Demo credentials

Seed data loads on startup for demos.

| Role | Email | Password |
|------|-------|----------|
| Admin | `admin@securebank.dev` | `Admin@123` |
| Customer | `priya@securebank.dev` | `Customer@123` |
| Customer | `rahul@securebank.dev` | `Customer@123` |

The seed also includes 90 days of normal transfer history (so `AMOUNT_SPIKE` has a baseline), one account with three community scam reports, and one suspected mule account. See [DEMO.md](DEMO.md) for a 3-minute walkthrough.

> These credentials are for local demo data only.

---

## API reference

All endpoints except `/api/auth/**` need `Authorization: Bearer <token>`.

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Register a customer |
| POST | `/api/auth/login` | Log in and receive a JWT |

### Accounts and transactions
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/accounts` | List my accounts |
| POST | `/api/accounts` | Open a new account |
| GET | `/api/accounts/{id}` | Account details |
| GET | `/api/accounts/{id}/transactions` | Paginated history with filters |
| GET | `/api/accounts/{id}/statement` | PDF statement for a date range |

### Transfers and Scam Shield
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/transfers` | Submit a transfer (`200` done · `202` needs confirmation · held · blocked) |
| POST | `/api/transfers/{ref}/confirm` | Confirm a medium-risk transfer |
| GET | `/api/transfers/held` | My held transfers |
| POST | `/api/transfers/held/{id}/cancel` | Cancel a held transfer |
| GET | `/api/payees` | List payees |
| GET | `/api/payees/lookup?accountNumber=` | Masked verified name lookup |
| POST | `/api/payees` | Add a payee |
| POST | `/api/scam-reports` | Report an account as a scam |
| POST | `/api/security/panic-freeze` | Freeze all my accounts |
| POST | `/api/security/unfreeze` | Unfreeze (password re-check required) |

### Admin (`ADMIN` role)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/admin/users` | Users (paginated, searchable) |
| GET | `/api/admin/accounts` | Accounts (paginated, searchable) |
| PATCH | `/api/admin/accounts/{id}/freeze` | Freeze an account |
| PATCH | `/api/admin/accounts/{id}/unfreeze` | Unfreeze an account |
| GET | `/api/admin/audit-logs` | Audit logs with filters |
| GET | `/api/admin/fraud/stats` | Fraud dashboard metrics |
| GET | `/api/admin/fraud/flags` | Flagged accounts |
| PATCH | `/api/admin/fraud/flags/{id}` | Confirm or dismiss a flag |
| GET | `/api/admin/fraud/held-transfers` | Held-transfer queue |

Full interactive documentation is at `/swagger-ui.html` once the backend is running.

### Error format

Every error uses the same shape:

```json
{
  "timestamp": "2026-12-20T10:15:30Z",
  "status": 422,
  "error": "Unprocessable Entity",
  "message": "Insufficient balance in account ****4821",
  "path": "/api/transfers"
}
```

---

## Key design decisions

### Why `@Transactional` for transfers
A transfer is two writes: a debit and a credit. If the credit fails after the debit succeeds, money disappears. `@Transactional` makes the pair atomic, so both commit or both roll back. The risk assessment and transaction record are written in the same unit of work, which keeps the audit trail consistent with the balances.

### Why `BigDecimal` for money
`double` is binary floating point and cannot represent most decimal fractions exactly: `0.1 + 0.2` gives `0.30000000000000004`. Across millions of transactions those errors add up. `BigDecimal` stores exact decimal values with explicit scale and rounding, which is what financial calculations need. Columns are mapped as `NUMERIC(19,2)`.

### How the JWT travels: Angular → interceptor → Spring Security filter
1. `POST /api/auth/login` returns a signed JWT.
2. Angular keeps the token in memory, with session storage only to survive a page refresh. Passwords are never stored.
3. An `HttpInterceptor` adds `Authorization: Bearer <token>` to every API request.
4. `JwtAuthenticationFilter` (a `OncePerRequestFilter`) validates the signature and expiry, loads the user and puts the `Authentication` in the `SecurityContext`.
5. Security rules and `@PreAuthorize` checks run. A `401` response makes the interceptor clear the session and redirect to login.

The backend is fully stateless: no HTTP session and no server-side token store.

### How optimistic locking prevents double-spending
`Account` has a `@Version` column. Two concurrent transfers that read the same balance both try to write. The first commit increments the version, and the second fails with `OptimisticLockException` because its version no longer matches. The API returns a clear `409 Conflict` instead of silently overwriting a balance. Optimistic locking suits this workload because conflicts are rare, so there is no cost of holding row locks on every read.

### Scam Shield design

**The problem it solves.** Fraud systems usually work *after* the fact. Scam Shield works *before* the debit, at the one moment the bank can still prevent the loss.

**Why the Strategy pattern for rules.** Each rule implements `FraudRule.evaluate(context) → RuleResult(score, code, reason)` and is a Spring `@Component`. The `RiskEngine` receives `List<FraudRule>` by injection and never needs to change when a rule is added, which follows the open/closed principle. Each rule is tested on its own, and weights are configuration rather than code.

**Why cooling-off works.** Scams such as digital arrest and fake KYC depend on **urgency**: "pay in the next 10 minutes or you will be arrested." A 30-minute hold breaks that pressure. It gives the victim time to call family, hang up, or simply think, and it gives the bank a window to act. Genuine customers are rarely affected, because only high-risk transfers are held and low-risk transfers go through with no friction.

**Why explain in plain language.** A generic "transaction declined" teaches nothing. "You've never paid this person, and this is 6x your usual amount" helps a customer recognise the scam themselves.

---

## Testing

```bash
cd backend && mvn verify          # unit + integration tests, JaCoCo report in target/site/jacoco
cd frontend && npm test -- --watch=false --browsers=ChromeHeadless
```

Coverage targets:
- `TransferService`: success, insufficient balance, same account, frozen account, daily limit, unauthorised owner
- Every `FraudRule`: both triggering and not triggering
- `RiskEngine`: score cap at 100 and level boundaries at 29, 30, 69 and 70
- Scam Shield flows: LOW instant, MEDIUM `202` then confirm, HIGH held with funds reserved, cancel, scheduler release, mule block
- Community flags (3 distinct reporters), mule detection job, Panic Freeze
- `@WebMvcTest` for controllers and a full `@SpringBootTest` transfer flow on H2
- Service-layer coverage of 70% or more

---

## Project structure

```
securebank/
├── backend/                     Spring Boot API
│   └── src/main/java/com/securebank/
│       ├── config/              Security, CORS, OpenAPI
│       ├── controller/          REST controllers
│       ├── dto/                 Request and response DTOs
│       ├── entity/              JPA entities
│       ├── exception/           Custom exceptions and GlobalExceptionHandler
│       ├── fraud/               Scam Shield: RiskEngine, rules, mule detection, schedulers
│       ├── mapper/              MapStruct mappers
│       ├── repository/          Spring Data repositories
│       ├── security/            JWT filter, JwtService, UserDetailsService
│       └── service/             Business logic
├── frontend/                    Angular SPA
│   └── src/app/
│       ├── core/                Interceptors, guards, services, models
│       ├── features/            auth, dashboard, accounts, payees, transfers,
│       │                        transactions, scam-shield, admin
│       └── shared/              Reusable components and pipes
├── docker-compose.yml
├── .github/workflows/ci.yml
├── DEMO.md
└── README.md
```

---

## Screenshots

_Screenshots will be added once the UI is complete._

| Dashboard | Scam Shield warning | Cooling-off hold | Admin fraud dashboard |
|-----------|--------------------|------------------|-----------------------|
| _coming soon_ | _coming soon_ | _coming soon_ | _coming soon_ |

---

## Roadmap

- [x] Repository setup, documentation and CI scaffold
- [ ] Backend: entities, repositories, DTOs and mappers
- [ ] Backend: JWT security and auth endpoints
- [ ] Backend: accounts, transfers and exception handling
- [ ] Backend: transaction history, PDF statements, admin and audit logging
- [ ] Backend: Scam Shield (payees, risk engine, holds, reports, mule detection, Panic Freeze, fraud stats)
- [ ] Backend: test suite and JaCoCo coverage
- [ ] Frontend: core services, interceptor, guards and auth pages
- [ ] Frontend: dashboard, accounts, payees, transfer and history
- [ ] Frontend: Scam Shield screens
- [ ] Frontend: admin pages and fraud dashboard
- [ ] Docker Compose and seed data

---

## Helpful links

If you or someone you know is the victim of a cyber fraud in India:
- **Call 1930**, the National Cyber Crime Helpline
- **Report online** at [cybercrime.gov.in](https://cybercrime.gov.in)

---

## License

Released under the [MIT License](LICENSE).

Built by [Shashwat Kumar Pandey](https://github.com/SHASHWATPANDEYOFFCOG).
