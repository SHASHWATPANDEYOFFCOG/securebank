# SecureBank

**A digital banking platform with Scam Shield: real-time fraud prevention that stops a scam transfer *before* the money leaves the account.**

[![CI](https://github.com/SHASHWATPANDEYOFFCOG/securebank/actions/workflows/ci.yml/badge.svg)](https://github.com/SHASHWATPANDEYOFFCOG/securebank/actions/workflows/ci.yml)
![Java](https://img.shields.io/badge/Java-17-007396?logo=openjdk&logoColor=white)
![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.3-6DB33F?logo=springboot&logoColor=white)
![Angular](https://img.shields.io/badge/Angular-20-DD0031?logo=angular&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![Tests](https://img.shields.io/badge/backend%20tests-105%20passing-brightgreen)
![Coverage](https://img.shields.io/badge/service%20coverage-93%25-brightgreen)
![License](https://img.shields.io/badge/license-MIT-blue)

![SecureBank dashboard](docs/screenshots/dashboard.png)

---

## Table of contents

- [The problem](#the-problem)
- [The answer: Scam Shield](#the-answer-scam-shield)
- [Screenshots](#screenshots)
- [Features](#features)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Demo credentials](#demo-credentials)
- [API reference](#api-reference)
- [Key design decisions](#key-design-decisions)
- [Testing](#testing)
- [Security](#security)
- [Project structure](#project-structure)
- [License](#license)

---

## The problem

Digital payment scams are one of the biggest problems in Indian banking today:

- **"Digital arrest" calls**, where fraudsters pose as police, CBI or customs officers on a video call
- **Fake job and investment offers** that ask for "registration fees" or "deposits"
- **KYC-update scams** that pressure the victim into acting immediately
- **Money mule accounts** that receive stolen money and move it out within minutes

Once a victim presses **Send**, the money is usually gone. Transfers settle instantly, and banks only investigate after a complaint, by which time the funds have passed through several mule accounts.

## The answer: Scam Shield

Scam Shield is a fraud-prevention layer that sits **inside** the transfer flow. It decides **before** any money is debited, and stays invisible for normal, safe transfers.

| # | Capability | What it does |
|---|-----------|--------------|
| 1 | **Real-time risk scoring** | Scores every transfer from 0 to 100 using the customer's own behaviour |
| 2 | **Plain-language explanations** | *"This is your first payment to this person."* · *"This is 9x more than you usually send."* |
| 3 | **Cooling-off hold** | High-risk transfers wait 30 minutes with the money reserved, and the customer can cancel at any time. Scammers rely on urgency, and the hold takes it away. |
| 4 | **Mule detection** | Community scam reports plus a scheduled fan-in / fast-out money-flow analysis |
| 5 | **Panic Freeze** | One tap freezes every account, cancels pending payments and shows the 1930 cyber-crime helpline |

### How a transfer is decided

```mermaid
flowchart TD
    A[Customer submits transfer] --> B{Ownership, payee,<br/>account status}
    B -- fails --> X[Rejected with clear error<br/>FAILED row recorded]
    B -- passes --> C{Receiver is a<br/>CONFIRMED mule?}
    C -- yes --> BLK[BLOCKED · HTTP 403<br/>no money moves]
    C -- no --> V{Balance and<br/>daily limit}
    V -- fails --> X
    V -- passes --> D[RiskEngine runs all<br/>FraudRule strategies]
    D --> E[Score = sum of triggered weights<br/>capped at 100]
    E --> F{Risk level}
    F -- "LOW (< 30)" --> L[COMPLETED · HTTP 200<br/>debit + credit in one transaction]
    F -- "MEDIUM (30-69)" --> M[CONFIRMATION_REQUIRED · HTTP 202<br/>reasons + scam tips]
    M --> M2{Customer ticks<br/>'I know this person'?}
    M2 -- confirms within 15 min --> L
    M2 -- cancels / times out --> CX[CANCELLED<br/>nothing moved]
    F -- "HIGH (>= 70)" --> H[HELD · HTTP 202<br/>funds moved to reserved balance]
    H --> H2{During the 30-minute window}
    H2 -- customer cancels --> CX2[Funds returned<br/>scam prevented]
    H2 -- Panic Freeze / admin rejects --> CX2
    H2 -- window ends --> REL[Scheduler releases to receiver]
    D -.-> RA[(RiskAssessment saved<br/>for every transfer)]
```

### The seven fraud rules

Each rule is an independent Spring `@Component` implementing `FraudRule` (Strategy pattern). Weights and thresholds live in `application.yml`.

| Code | Triggers when | Weight | Reason shown to the customer |
|------|---------------|:------:|------------------------------|
| `NEW_PAYEE` | First payment to this payee, or payee added less than 24 hours ago | 25 | "This is your first payment to this person." |
| `AMOUNT_SPIKE` | Amount is more than 3x the customer's 90-day average | 25 | "This is 9x more than you usually send." |
| `VELOCITY` | More than 3 transfers in 10 minutes | 20 | "You've made several transfers in a few minutes." |
| `ODD_HOURS` | Between 12 AM and 5 AM in the customer's time zone | 15 | "Transfers at this hour are often linked to scams." |
| `BALANCE_DRAIN` | Transfer takes more than 80% of the balance | 20 | "This will empty most of your account." |
| `RECENT_SECURITY_CHANGE` | Password changed in the last 24 hours | 20 | "Your password was changed recently." |
| `FLAGGED_RECEIVER` | Receiver has an open community-report or mule flag | 40 | "Other users have reported this account for scams." |

**Risk levels:** `LOW` below 30 · `MEDIUM` 30 to 69 · `HIGH` 70 and above. A `CONFIRMED` mule is blocked outright, before scoring.

---

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/medium-risk-warning.png" alt="Medium-risk warning"><br><b>Medium risk:</b> reasons, score and step-up confirmation</td>
    <td width="50%"><img src="docs/screenshots/cooling-off-hold.png" alt="Cooling-off hold"><br><b>High risk:</b> 30-minute cooling-off hold with live countdown</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/add-payee-flagged.png" alt="Flagged payee"><br><b>Payee check:</b> masked verified name and community warning</td>
    <td><img src="docs/screenshots/panic-freeze.png" alt="Panic Freeze"><br><b>Panic Freeze:</b> every account frozen, helpline 1930</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/scam-shield.png" alt="Scam Shield center"><br><b>Scam Shield center:</b> protection summary and the seven signals</td>
    <td><img src="docs/screenshots/admin-fraud-dashboard.png" alt="Admin fraud dashboard"><br><b>Fraud command center:</b> amount protected, rules, review queues</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/transactions.png" alt="Transaction history"><br><b>History:</b> filters, sorting, pagination, PDF statement</td>
    <td><img src="docs/screenshots/login.png" alt="Sign in"><br><b>Sign in</b></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/mobile-dashboard.png" alt="Mobile dashboard" width="260"> <img src="docs/screenshots/mobile-scam-shield.png" alt="Mobile Scam Shield" width="260"><br><b>Mobile (390px)</b></td>
    <td><img src="docs/screenshots/admin-mule-detection.png" alt="Mule detection"><br><b>Mule detection:</b> fan-in / fast-out flags with confirm and dismiss</td>
  </tr>
</table>

More in [`docs/screenshots`](docs/screenshots).

---

## Features

### Core banking
- **Authentication:** registration with strong-password rules and a live strength meter; JWT sign-in; BCrypt hashing; roles `CUSTOMER` and `ADMIN`
- **Accounts:** savings and current accounts with generated 12-digit numbers and an optional opening deposit. Ownership is enforced in the service layer.
- **Fund transfers:** atomic debit and credit with `@Transactional`, a configurable daily limit, optimistic locking against double-spending, and a transaction row for every attempt, including failed ones
- **Transaction history:** paginated and sortable, filtered by date range, type, status, amount range and free text; PDF statements generated with OpenPDF
- **Dashboard:** total balance with show/hide, account cards, 30-day money in and out, a 6-month cash-flow chart and recent activity
- **Admin panel:** users, accounts with freeze and unfreeze, all transactions with risk scores, and filterable audit logs
- **Audit logging:** sign-ins, failed sign-ins, transfers, holds, freezes, payee changes, reports and admin decisions, written after commit through Spring events

### Scam Shield
- **Payees with name confirmation:** the bank-verified holder name is shown masked (`K****a I****r`) before the payee can be saved, along with a warning if the account has been reported
- **Real-time risk engine:** seven pluggable rules, scored before any debit, with a `RiskAssessment` stored for every transfer
- **Step-up confirmation:** medium-risk transfers need an explicit *"I know this person and this is not a request from a stranger"* within 15 minutes, or they expire
- **Cooling-off holds:** high-risk transfers are held with a live countdown and a Cancel button. A `@Scheduled` job releases expired holds and blocks them if the receiver was frozen in the meantime.
- **Community scam reports:** 3 or more reports from **different** customers create a flag automatically
- **Mule detection job:** every 15 minutes, flags accounts that receive money from 5 or more senders within 24 hours and send out 80% or more of it within 2 hours
- **Panic Freeze:** freezes every account, cancels holds and pending confirmations, and shows 1930 and cybercrime.gov.in. Lifting it requires the password.
- **Admin fraud dashboard:** amount protected, scams prevented, risk distribution, top triggered rules, a 7-day hold trend and reports by category, plus held-transfer and flag review queues

### Frontend experience
- Dark-first design system: tokens, custom buttons, chips, cards, and a fully re-skinned Angular Material
- Responsive from 1440px down to 360px, with a drawer navigation and card lists on small screens, and no horizontal overflow (verified automatically)
- Accessible: semantic landmarks, skip link, visible focus, labelled icon buttons, `aria-live` status messages, risk communicated by icon + text rather than colour alone, a table view for every chart, and support for reduced motion
- Lazy-loaded routes, `OnPush` change detection and signals throughout

---

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        UI[Angular 20 SPA<br/>standalone + signals]
        INT[Interceptors<br/>JWT · errors · loading]
        UI --> INT
    end

    subgraph Edge[nginx]
        NG[Static app +<br/>/api reverse proxy]
    end

    subgraph Backend[Spring Boot 3]
        F[JwtAuthenticationFilter]
        CTRL[REST controllers]
        SVC[Services]
        RE[Scam Shield<br/>RiskEngine + 7 FraudRules]
        SCH[Schedulers<br/>hold release · mule detection]
        EVT[Audit listener<br/>after commit]
        REPO[Spring Data JPA]
        F --> CTRL --> SVC
        SVC --> RE
        SVC --> REPO
        SVC -. events .-> EVT
        SCH --> SVC
        EVT --> REPO
    end

    DB[(PostgreSQL)]

    INT --> NG --> F
    REPO --> DB
```

---

## Tech stack

| Layer | Technology |
|-------|-----------|
| Backend | Java 17, Spring Boot 3.3 (Web, Data JPA, Security, Validation, Actuator), JJWT 0.12, Lombok, MapStruct |
| Database | PostgreSQL 16 (H2 for the `dev` and `test` profiles) |
| API docs | springdoc-openapi (Swagger UI) |
| PDF | OpenPDF |
| Frontend | Angular 20 (standalone components, signals), Angular Material, Reactive Forms, RxJS, hand-built SVG charts |
| Testing | JUnit 5, Mockito, Spring Boot Test, MockMvc, JaCoCo, Jasmine/Karma, Playwright |
| DevOps | Docker, Docker Compose, nginx, GitHub Actions |

---

## Getting started

### Option 1: Docker (everything, with PostgreSQL)

```bash
git clone https://github.com/SHASHWATPANDEYOFFCOG/securebank.git
cd securebank
cp .env.example .env            # set POSTGRES_PASSWORD and JWT_SECRET (openssl rand -base64 48)
docker compose up --build
```

| Service | URL |
|---------|-----|
| App | http://localhost:4200 |
| API | http://localhost:8080/api |
| Swagger UI | http://localhost:8080/swagger-ui.html |

### Option 2: Run locally (no database install needed)

The `dev` profile uses an in-memory H2 database and seeds the demo data on every start.

```bash
# Terminal 1: backend (Java 17; Maven is bundled via the wrapper)
cd backend
./mvnw spring-boot:run -Dspring-boot.run.profiles=dev      # Windows: mvnw.cmd ...

# Terminal 2: frontend (Node 20+)
cd frontend
npm install
npm start                       # http://localhost:4200, proxies /api to :8080
```

To use PostgreSQL locally instead, run the backend without the `dev` profile and set `DB_URL`, `DB_USERNAME` and `DB_PASSWORD`.

### Configuration

All secrets come from environment variables. See [`.env.example`](.env.example).

| Variable | Purpose | Default |
|----------|---------|---------|
| `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` | PostgreSQL connection | local `securebank` database |
| `JWT_SECRET` | HMAC signing key (Base64, at least 256 bits) | development-only key; **always override** |
| `JWT_EXPIRATION_MS` | Access-token lifetime | 1 hour |
| `CORS_ALLOWED_ORIGINS` | Allowed origin patterns | `http://localhost:4200` |
| `DAILY_TRANSFER_LIMIT` | Per-customer daily limit (₹) | 200000 |
| `COOLING_OFF_MINUTES` | High-risk hold duration | 30 |
| `SEED_DATA` | Load demo data into an empty database | true |

Rule weights, thresholds and the mule-detection parameters are under `securebank.scam-shield` in [`application.yml`](backend/src/main/resources/application.yml).

---

## Demo credentials

| Role | Email | Password |
|------|-------|----------|
| Fraud admin | `admin@securebank.dev` | `Admin@123` |
| Customer | `priya@securebank.dev` | `Customer@123` |
| Customer | `rahul@securebank.dev` | `Customer@123` |

The sign-in page has one-click buttons for the first two. Demo data only; these never exist outside a seeded database.

**What the seed sets up**

| Account | Holder | Purpose in the demo |
|---------|--------|---------------------|
| `502100001001` / `…1002` | Priya Sharma | Six months of salary, rent and small transfers, the `AMOUNT_SPIKE` baseline |
| `502100002001` | Rahul Verma | Priya's established payee (low-risk payments) |
| `502100003001` | Kavya Iyer | A clean account to add as a **new** payee (medium risk) |
| `502100009001` | Ankit Malhotra | **Reported** by three different customers (open community flag) |
| `502100009002` | Vikram Rao | Received from 5 people and forwarded 85% within an hour; flagged as a **suspected mule** at startup |

Plus a week of past Scam Shield decisions, so the admin dashboard has history (₹98,000 already protected). See [DEMO.md](DEMO.md) for a 3-minute walkthrough.

---

## API reference

All endpoints except sign-in and registration need `Authorization: Bearer <token>`. Interactive docs are at `/swagger-ui.html`.

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Register a customer, returns a JWT |
| POST | `/api/auth/login` | Sign in, returns a JWT |
| GET | `/api/auth/me` | Current user |

### Accounts and history
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/accounts` | My accounts |
| POST | `/api/accounts` | Open an account (optional opening deposit) |
| GET | `/api/accounts/summary` | Dashboard: balances, 30-day flows, 6-month cash flow, recent activity |
| GET | `/api/accounts/{id}` | Account details (owner only) |
| GET | `/api/accounts/{id}/transactions` | `page`, `size`, `sort`, `from`, `to`, `type`, `status`, `minAmount`, `maxAmount`, `search` |
| GET | `/api/accounts/{id}/statement?from=&to=` | PDF statement |

### Transfers and Scam Shield
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/transfers` | Send money. `200` completed · `202` confirmation required or held · `403` blocked. The body always carries the risk assessment. |
| GET | `/api/transfers/{ref}` | A transfer with its assessment |
| POST | `/api/transfers/{ref}/confirm` | Step-up confirmation (`{"acknowledged": true}`) |
| POST | `/api/transfers/{ref}/cancel` | Cancel a pending or held transfer |
| GET | `/api/transfers/held` | My transfers in cooling-off |
| GET | `/api/transfers/limits` | Daily limit, used today, remaining |
| GET | `/api/payees` · POST `/api/payees` · DELETE `/api/payees/{id}` | Manage payees |
| GET | `/api/payees/lookup?accountNumber=` | Masked verified name, plus a flag warning |
| GET | `/api/scam-shield/summary` | My assessments by level, holds, scams prevented, recent decisions |
| GET | `/api/scam-shield/policy` | Active rules, weights and thresholds |
| POST | `/api/scam-reports` · GET `/api/scam-reports/mine` | Report an account; my reports |

### Security center
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/security/status` | Freeze state, holds, recent sign-ins, active warnings |
| POST | `/api/security/panic-freeze` | Freeze all my accounts, cancel holds and pending transfers |
| POST | `/api/security/unfreeze` | Lift Panic Freeze (password + confirmation) |
| POST | `/api/security/change-password` | Change password |
| GET | `/api/security/events` | My security event history |

### Admin (`ADMIN` role)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/admin/overview` | Bank-wide totals |
| GET | `/api/admin/users` · `/api/admin/accounts` · `/api/admin/transactions` | Paginated, searchable lists |
| PATCH | `/api/admin/accounts/{id}/freeze` · `/unfreeze` | Freeze or unfreeze |
| GET | `/api/admin/audit-logs` | Filter by user, action and date range |
| GET | `/api/admin/fraud/stats` | Fraud dashboard metrics |
| GET | `/api/admin/fraud/flags` · PATCH `/api/admin/fraud/flags/{id}` | Review flags (`CONFIRM` freezes the account) |
| GET | `/api/admin/fraud/held-transfers` · PATCH `…/{id}/reject` | Held-transfer queue; reject and refund |
| GET | `/api/admin/fraud/reports` | Community reports |
| POST | `/api/admin/fraud/mule-detection/run` | Run mule detection now |

### Error format

Every error uses one shape; validation errors add `fieldErrors`:

```json
{
  "timestamp": "2026-12-20T10:15:30Z",
  "status": 422,
  "error": "Unprocessable Entity",
  "message": "Insufficient balance in account ****1001. Available: Rs. 4,000.00",
  "path": "/api/transfers",
  "code": "INSUFFICIENT_BALANCE"
}
```

---

## Key design decisions

### Why `@Transactional` for transfers
A transfer is two writes: a debit and a credit. If the credit failed after the debit succeeded, money would disappear. `@Transactional` makes them atomic, and the `Transaction` row and `RiskAssessment` are written in the same unit, so the audit trail always matches the balances.

Failed attempts are the exception. They're recorded by `TransactionRecorder` in a **separate** `REQUIRES_NEW` transaction, so the `FAILED` row survives the rollback of the transfer that failed.

### Why `BigDecimal` for money
`double` is binary floating point and can't represent most decimal fractions exactly: `0.1 + 0.2` is `0.30000000000000004`. Over millions of transactions those errors add up. Every amount is a `BigDecimal`, scaled to 2 places with banker's rounding and stored as `NUMERIC(19,2)`.

### How the JWT travels: Angular → interceptor → Spring Security filter
1. `POST /api/auth/login` returns a signed HS384 JWT with an expiry.
2. Angular keeps the session in a signal, backed by `sessionStorage` so a refresh keeps you signed in and closing the tab signs you out. Passwords are never stored.
3. `authInterceptor` adds `Authorization: Bearer <token>`, but only to SecureBank API calls, never to third-party hosts or the login endpoint.
4. `JwtAuthenticationFilter` (a `OncePerRequestFilter`) verifies the signature and expiry, loads the user and populates the `SecurityContext`. The backend is stateless.
5. URL rules (`/api/admin/**` needs `ADMIN`) and `@PreAuthorize` apply, and ownership is checked again in every service.
6. A `401` makes `errorInterceptor` sign the user out, but **only if the failing request carried the current token**. A late 401 from a request sent before sign-out can't log out the next user.

### How optimistic locking prevents double-spending
`Account` has a `@Version` column. Two concurrent transfers that read the same balance both try to write. The first commit bumps the version, and the second fails with an optimistic-lock exception instead of silently overwriting the balance. The API returns `409 Conflict` with *"No money was moved; please try again."* Optimistic locking suits this workload: conflicts are rare, so no read pays the cost of a row lock.

### How the cooling-off hold reserves money
A held transfer moves the amount from `balance` into a separate `reservedBalance` on the sender's account. The customer can't spend it twice, but it hasn't left the bank. Cancelling, a Panic Freeze or an admin rejection moves it back. Release moves it to the receiver. The ledger total (`balance + reservedBalance`) is unchanged until the money actually leaves.

### Scam Shield design

**The problem it solves.** Fraud systems usually work after the fact. Scam Shield acts at the one moment the bank can still prevent the loss: before the debit.

**Why the Strategy pattern for rules.** Each rule implements `FraudRule.evaluate(context) → RuleResult(code, score, reason)` and is a Spring `@Component`. `RiskEngine` receives `List<FraudRule>` by injection, so adding a rule means adding a class, with no change to the engine (open/closed principle). Each rule is unit-tested on its own, and weights are configuration, not code.

**Why triggered rules are a child table, not JSON.** Storing them as an `@ElementCollection` (`risk_assessment_rules`) makes "top triggered rules" a plain `GROUP BY`, with no JSON parsing in reporting queries.

**Why cooling-off works.** Digital-arrest and fake-KYC scams depend on urgency: *"pay in the next 10 minutes or you'll be arrested."* A 30-minute pause breaks that pressure. The victim can hang up, call family, or just think, and the bank gets a window to act. Genuine customers rarely notice, because only high-risk transfers are held.

**Why plain language.** "Transaction declined" teaches nothing. *"You've never paid this person, and this is 9x your usual amount"* helps the customer recognise the scam themselves.

**The UI never decides.** Angular only renders the backend's verdict. There is no client-side scoring to bypass.

### Audit logging without cluttering business code
Services publish an `AuditEvent` in one line. `AuditEventListener` persists it with `@TransactionalEventListener` **after commit**, in its own transaction, so the log never records an action that was rolled back. Events raised outside a transaction, such as a failed sign-in, are written immediately.

---

## Testing

| Suite | What it covers | Result |
|-------|----------------|--------|
| Backend unit tests | Every `FraudRule` (fires and doesn't fire), `RiskEngine` cap and 29/30/69/70 boundaries, `TransferService` (success, insufficient balance, same account, frozen account, daily limit, unauthorised owner, payee required, medium/high/blocked, confirm, expiry, cancel), `AccountService`, `JwtService` | ✅ |
| `@WebMvcTest` | `TransferController` (200/202/403 mapping, validation, error shape), `AuthController` | ✅ |
| `@SpringBootTest` on H2 | Full flows over HTTP and real security: LOW completes, MEDIUM `202` then confirm, HIGH held with funds reserved, cancel, **scheduler releases an expired hold**, confirmed mule blocked, 3 distinct reporters flag an account (one reporter ×3 doesn't), mule detection, Panic Freeze + unfreeze, admin review, statements, payees, security center | ✅ |
| **Backend total** | `mvn verify`: **105 tests**, JaCoCo gate on `service.impl` + `fraud` | ✅ **93% line coverage** (gate 70%) |
| Angular unit tests | `AuthService`, route guards, `TransferComponent`, interceptors (including the stale-401 race), pipes | ✅ **27 / 27** |
| Browser end-to-end | Real browser against the running app: sign-in, every Scam Shield outcome, payees, PDF, reporting, Panic Freeze, admin review, freeze/unfreeze, role guards, no horizontal overflow at 1440/1280/1024/768/390/360px, no unexpected console errors | ✅ **40 / 40** |

```bash
cd backend  && ./mvnw verify                                          # tests + coverage report in target/site/jacoco
cd frontend && npm test -- --watch=false --browsers=ChromeHeadless
cd frontend && npm run e2e        # needs a freshly seeded dev backend + `npm start`; BROWSER_CHANNEL=msedge for Edge
```

---

## Security

- Passwords hashed with BCrypt; never logged, returned or stored in the browser
- Stateless JWT with signature and expiry checks; the signing key comes from the environment and must be at least 256 bits
- Authorisation enforced twice: at the URL layer and inside every service (customers can only touch their own accounts, payees and transfers)
- Bean Validation on every request, plus whitelisted sort fields to stop crafted query parameters
- Account numbers and holder names masked wherever the full value isn't needed
- Clickjacking protection (`X-Frame-Options: DENY`) and a CORS allow-list
- Every sensitive action is audit-logged with user, IP and timestamp

See [SECURITY.md](SECURITY.md) to report a vulnerability, and [CONTRIBUTING.md](CONTRIBUTING.md) for development conventions.

---

## Project structure

```
securebank/
├── backend/                         Spring Boot API
│   ├── Dockerfile
│   └── src/main/java/com/securebank/
│       ├── audit/                   AuditEvent, publisher and after-commit listener
│       ├── config/                  Security, CORS, OpenAPI, scheduling, typed properties, demo seeder
│       ├── controller/              REST controllers
│       ├── dto/                     Request/response records by area
│       ├── entity/                  JPA entities and enums
│       ├── exception/               Business exceptions and GlobalExceptionHandler
│       ├── fraud/                   RiskEngine, rules/, HoldProcessor, schedulers, MuleDetectionService
│       ├── mapper/                  MapStruct and view mappers
│       ├── repository/              Spring Data repositories
│       ├── security/                JWT service, filter, user details, entry point
│       ├── service/                 Interfaces, impl/ and support/
│       └── util/                    Masking and money helpers
├── frontend/                        Angular 20 SPA
│   ├── Dockerfile · nginx.conf
│   ├── e2e/                         Browser end-to-end suite
│   └── src/app/
│       ├── core/                    Models, services, interceptors, guards
│       ├── shared/                  Design-system components, charts, pipes
│       └── features/                auth, dashboard, accounts, payees, transfers, transactions,
│                                    scam-shield, security, settings, admin
├── docs/screenshots/
├── .github/                         CI workflow, Dependabot, issue and PR templates
├── docker-compose.yml
├── CHANGELOG.md · CONTRIBUTING.md · SECURITY.md · DEMO.md
└── README.md
```

---

## Helpful links

If you or someone you know has lost money to a cyber fraud in India:
- **Call 1930**, the National Cyber Crime Helpline
- **Report online** at [cybercrime.gov.in](https://cybercrime.gov.in)

---

## License

Released under the [MIT License](LICENSE).

Built by [Shashwat Kumar Pandey](https://github.com/SHASHWATPANDEYOFFCOG).
