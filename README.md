# Fattura Facile - Enterprise ERP Frontend

[![CI](https://github.com/FatturaFacile/web-frontend/actions/workflows/ci.yml/badge.svg?branch=dev)](https://github.com/FatturaFacile/web-frontend/actions/workflows/ci.yml)
[![Deploy Dev](https://github.com/FatturaFacile/web-frontend/actions/workflows/deploy-dev.yml/badge.svg)](https://github.com/FatturaFacile/web-frontend/actions/workflows/deploy-dev.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Fattura Facile is the Angular single-page application for a multi-tenant enterprise resource planning platform. It provides the browser interface for Italian and Swiss business workflows, including accounting and invoicing, CRM and master data, treasury, purchasing, inventory, operations, human resources, compliance, analytics, and tenant administration.

## Key Features

- User registration and login, SSO completion, password recovery, email verification, invitation acceptance, and two-factor setup.
- Role-, menu-, module-, and feature-flag-gated navigation with standalone, lazy-loaded Angular routes.
- Sales, purchasing, procurement, treasury, inventory, logistics, accounting, general ledger, payroll, attendance, field service, CRM, projects, and DMS workflows.
- Italian and Swiss fiscal functionality, including SDI and document flows, VAT, intrastat, customs, QR-bills, and related tax and reporting screens.
- Multi-language UI for Italian, English, German, and French, with runtime locale and theme selection.
- Public and tenant-facing portals, including supplier, customer, dock, chatbot, repair, RMA, and invitation flows.
- PWA service-worker support, browser telemetry through OpenTelemetry, and generated API/OpenAPI integration.
- Excel export, PDF rendering, document workflows, charts, and reusable NG-ZORRO-based enterprise components.

## Architecture & Tech Stack

- **Framework:** Angular 22.3, standalone components, Angular Router, functional route guards, and lazy-loaded feature routes.
- **Language and build:** TypeScript 6.0, RxJS 7.8, Angular CLI/build tooling, SCSS, and Less.
- **UI:** NG-ZORRO/Ant Design 22.2, Angular CDK, Ant Design Icons, and Font Awesome Free.
- **State:** Angular signals plus `@ngrx/signals` signal stores.
- **Backend integration:** Angular `HttpClient` with fetch support, REST API services, SignalR, CSRF/XSRF handling, tenant and credentials headers, idempotency and optimistic-lock interceptors, and an OpenAPI-generated schema.
- **Observability and PWA:** OpenTelemetry browser tracing and Angular Service Worker/PWA support.
- **Testing and documentation:** Vitest, Playwright, axe-core, Storybook, ESLint, and Prettier.
- **Structure:** The application is divided into `core`, `domain`, `data-access`, `shared`, `layout`, and `features` layers, with route-level lazy loading and API services in `src/app/core/api`.

## Prerequisites

- Node.js `>=22.15.0`
- pnpm `>=10.0.0`; the repository pins `pnpm@12.30.1` in `package.json`
- A reachable backend API using the URL configured for the selected build/serve environment
- HTTPS trust for local development
  - `.NET SDK 11` is used by the repository's E2E workflow for the backend
  - `dotnet dev-certs https --trust` creates a trusted local certificate used by `pnpm start`
- Playwright browser binaries for local E2E tests

## Getting Started

### 1. Clone and install

```bash
git clone https://github.com/FatturaFacile/web-frontend.git
cd web-frontend
corepack enable
corepack prepare pnpm@12.30.1 --activate
pnpm install --frozen-lockfile
```

### 2. Configure environment settings

Start with `.env.example` for local overrides:

```bash
cp .env.example .env
```

The build wrapper resolves settings in this order:

1. Process/shell environment variables
2. the root `.env` file
3. `env/<configuration>.env`

Supported variables are documented in `.env.example`:

- `API_BASE_URL`: API base path or absolute URL
- `API_PROXY_TARGET`: backend target for the Angular development proxy
- `DEMO_MODE`: whether demo login credentials are pre-filled
- `TERMS_URL` and `PRIVACY_URL`: optional registration-page links
- `APP_VERSION`: optional application version override
- `OTEL_ENABLED`, `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_TRACES_SAMPLER_ARG`, and `OTEL_SERVICE_NAME`: optional browser telemetry settings

The repository includes presets in `env/`:

- `env/development.env`: shared development API at `https://dev-api.fatturafacile.eu`
- `env/local.env`: local backend at `https://localhost:7158`
- `env/dev.env`: same-origin API for the dev deployment
- `env/production.env`: production API
- `env/demo.env`: public demo API and demo mode

For a local backend, copy or customize `.env` and set:

```dotenv
API_BASE_URL=/api/v1
API_PROXY_TARGET=https://localhost:7158
```

Do not commit the local `.env` file or real credentials.

### 3. Trust the local HTTPS certificate

```bash
dotnet dev-certs https --trust
```

The serve wrapper exports and uses `certs/localhost.pem` and `certs/localhost.key` automatically.

### 4. Run locally

Shared development API:

```bash
pnpm start
```

Local backend on `https://localhost:7158`:

```bash
pnpm run start:local
```

The development server runs at `https://localhost:4200`. Relative `/api` requests are forwarded to `API_PROXY_TARGET`, including the SignalR WebSocket endpoint under `/api/v1/realtime`.

### 5. Build

```bash
pnpm run build
pnpm run build --configuration dev
pnpm run build --configuration local
pnpm run build --configuration production
pnpm run build --configuration production,demo
```

## Testing & CI

```bash
# Unit tests
pnpm test

# CI-style sharded unit tests with coverage
pnpm run test:ci

# Lint and formatting checks
pnpm run lint
pnpm run format:check

# Playwright browser tests
pnpm exec playwright install --with-deps
pnpm run e2e

# Accessibility Playwright suite
pnpm run e2e:a11y

# Storybook
pnpm run storybook

# Design-token consistency
pnpm run tokens:check
```

Unit specifications are under `src/**/*.spec.ts`; Playwright suites are in `e2e/`.

GitHub Actions include:

- `ci.yml`: lint, sharded Vitest coverage, merge coverage validation, and build checks
- `ci-quality.yml`: dependency security auditing and merge gates
- `e2e-layout-crud.yml`: Playwright layout and CRUD suites against a local .NET 11 backend
- `deploy-dev.yml`: build and deploy the `dev` configuration
- `deploy.yml`: production/demo build, GitHub Pages deployment, and release assets
- `main-source.yml`: enforces pull requests into `main` from `dev`

## Project Structure

```text
.
├── .github/workflows/     # CI, deployment, security, and E2E workflows
├── .sandbox/              # Agent sandbox Docker and configuration
├── certs/                 # Local HTTPS certificate documentation and git-ignored files
├── docs/                  # Design-system and implementation documentation
├── env/                   # Environment presets for local, dev, demo, and production
├── e2e/                   # Playwright end-to-end specifications
├── public/                # Static assets, icons, manifest, and PWA theme bootstrap
├── scripts/               # Environment generation, API checks, tests, and token tooling
├── src/
│   ├── app/
│   │   ├── core/          # Authentication, API services, interceptors, i18n, PWA, telemetry
│   │   ├── domain/        # Domain models and repository contracts
│   │   ├── data-access/   # DTOs, mappers, and HTTP repository implementations
│   │   ├── layout/        # Header, sidebar, and breadcrumb shell
│   │   ├── shared/        # Reusable components, directives, pipes, and utilities
│   │   └── features/      # Lazy-loaded ERP and public-facing feature modules
│   ├── environments/      # Compile-time environment values
│   ├── stories/           # Storybook stories
│   └── styles.scss        # Global application styles
├── src/app/core/api/      # HTTP API service implementations
├── tests/                 # Additional test helpers/configuration
├── angular.json           # Angular build, serve, test, and Storybook targets
├── openapi.json           # Backend API contract checked into the repository
└── package.json           # Dependencies and project commands
```

## License & Contributing

This project is licensed under the [MIT License](LICENSE).

No `CONTRIBUTING.md` file is currently present in the repository.

## Related Repositories & Documentation

- [web-api](https://github.com/FatturaFacile/web-api) - backend API and OpenAPI source used by this frontend
- [web-frontend-inglorious](https://github.com/FatturaFacile/web-frontend-inglorious) - experimental lighter frontend port
- [website](https://github.com/FatturaFacile/website) - public website and demo entry point
- [FatturaFacile](https://github.com/FatturaFacile/FatturaFacile) - organization overview and repository map
