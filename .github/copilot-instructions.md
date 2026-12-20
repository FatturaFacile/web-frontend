# GitHub Copilot Instructions

Canonical reference: see [AGENTS.md](../AGENTS.md) at repository root for complete architecture, coding standards, and workflow rules.

## Core Directives & Quality Gates
- **Package Manager & Hosting**: Use `pnpm` exclusively (`pnpm install --frozen-lockfile`). Deployed on **GitHub Pages**.
- **Framework & Architecture**: **Angular latest** standalone components (`bootstrapApplication`, default `OnPush`), Layered Clean Architecture (**no DDD**), TypeScript strict mode, **NG-ZORRO-AntD** (`ng-zorro-antd`).
- **Templates & Reactivity**: Native control flow (`@if`, `@for`, `@switch`), Angular **Signals** (`signal()`, `computed()`, `linkedSignal()`, `input()`, `output()`, `model()`), and `@ngrx/signals` (`signalStore`).
- **Accessibility & Strict i18n**: 100% English code/comments, WCAG AA / AXE compliance, **zero static frontend `i18n` JSON files** — all translations come from `web-api` database seeders across the 5 supported locales (`it-CH`, `de-CH`, `fr-CH`, `en`, `it-IT`).
- **Secret Hygiene**: Use `TEST_PASSWORD` from `src/testing/credentials.ts` in specs; never hardcode credentials.

## Local Static Verification (CI-Only Test Execution)
- Build: `pnpm run build`
- Lint (zero warnings + Qodana Community): `pnpm run lint`
- Type Check (App + Specs): `pnpm exec tsc --noEmit -p tsconfig.app.json` and `pnpm exec tsc --noEmit -p tsconfig.spec.json`
- API Contracts: `pnpm run api:contract`
- **Never run `pnpm test`, `vitest`, or `playwright` locally** (target >= 90%–100% coverage executed exclusively in GitHub Actions CI) and **never run `git push`**.
