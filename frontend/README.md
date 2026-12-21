# SecureBank frontend

Angular 20 single-page app (standalone components, signals, OnPush, Angular Material re-skinned to the SecureBank design system).
See the [root README](../README.md) for the full project overview.

```bash
npm install
npm start            # http://localhost:4200, proxies /api to http://localhost:8080
npm test -- --watch=false --browsers=ChromeHeadless
npx ng build --configuration production
```

## Layout

```
src/app/
├── core/        models, typed services, JWT + error + loading interceptors, route guards, utils
├── shared/      design-system components (cards, risk meter, countdown, Panic Freeze, charts), pipes
└── features/    auth, dashboard, accounts, payees, transfers, transactions, scam-shield, security, settings, admin
```

Every Scam Shield decision comes from the API: the UI never scores a transfer itself, it only renders the
backend's verdict (completed, confirmation required, held, blocked).
