# AGENTS.md — FatturaFacile Frontend (`web-frontend` — Angular Latest / NG-ZORRO / Signals)

Single source of truth for AI coding agents working on the **FatturaFacile** enterprise ERP frontend for cross-border Switzerland (CH) & Italy (IT) fiscal compliance.

---

## 1. Project & Stack Overview

- **Core Framework & Compiler**: **Angular latest** (CLI, CDK, and Build in lockstep) and **TypeScript latest** (strict mode, isolated modules). Exact pinned versions live only in `package.json`.
- **Package Manager**: **`pnpm`** strictly enforced via `only-allow pnpm` and `packageManager`. Never use `npm` or `yarn`.
- **Hosting & Deployment**: Deployed as an SPA on **GitHub Pages**.
- **UI Components & Icons**: **NG-ZORRO-AntD** (`ng-zorro-antd`), Ant Design Icons, FontAwesome Free (never Bootstrap or Angular Material).
- **Paired Backend**: ASP.NET Core on `.NET latest` (`web-api`), cookie-based SPA authentication (`HttpOnly`, `Secure`, `SameSite`), REST under `/api/v1`, and SignalR hub at `/api/v1/realtime` (`@microsoft/signalr`, single shared connection owned by `RealtimeConnectionService`).
- **Styling & Preprocessors**: Component-scoped SCSS and Less theme bundles (`theme.less`, `theme-dark.less` for dynamic light/dark theming).
- **Architectural Pattern — Layered Clean Architecture (No DDD)**:
  - Do **not** introduce Tactical DDD boilerplate (no Aggregate base classes, Domain Event buses, or complex ValueObject hierarchies). Keep models clean and pragmatic:
  - `src/app/domain/` (`@domain`): Pure domain models, types, and abstract repository tokens/interfaces decoupled from Angular UI or wire DTOs.
  - `src/app/data-access/` (`@data-access`): Wire DTOs, bidirectional mappers, and concrete HTTP repository implementations communicating with `web-api`.
  - `src/app/core/` (`@core`): Application singletons, `AuthStore`, HTTP interceptor pipeline (credentials, CSRF refresh, tenant headers, idempotency keys, optimistic locking, error handling), backend-driven i18n translation service, PWA services, and theming.
  - `src/app/shared/` (`@shared`): Reusable UI widgets (`ResourcePanel`, `BaseTable`, `SignaturePad`, `PageHeader`), DOM directives, formatting pipes, and export utilities.
  - `src/app/features/` (`@features/*`): Lazy-loaded vertical business domains (`accounting`, `automotive`, `crm`, `customs`, `dashboard`, `dms`, `field-service`, `inventory`, `manufacturing`, `procurement`, `purchases`, `rent`, `retail`, `sales`, `settings`, `time-attendance`, `treasury`, etc.).
  - `src/app/layout/`: Application shell (`HeaderComponent`, `SidebarComponent`, `BreadcrumbComponent`).

---

## 2. Language, Coding & Quality Standards

- **100% English**: All source code, identifiers, comments, JSDoc/TSDoc comments, branch names, technical docs, and Conventional Commit messages must be written strictly in **English**.
- **TypeScript Strictness & ESLint (`@typescript-eslint` + Qodana Community)**:
  - Zero-warning tolerance across `pnpm run lint` and **Qodana Community**. Never use `any`; use `unknown` with type guards or narrowing.
  - **Array Syntax (`@typescript-eslint/array-type`)**: Always use `T[]` / `readonly T[]` instead of `Array<T>` / `ReadonlyArray<T>`.
  - **Object Shapes (`@typescript-eslint/consistent-type-definitions`)**: Always use `interface` instead of `type` for object shapes and DTOs (reserve `type` strictly for unions, intersections, mapped types, or primitives).
  - **Unused Symbols (`@typescript-eslint/no-unused-vars`)**: Remove unused imports and variables (e.g., unused `vi` in `.spec.ts` files) or prefix intentionally unused parameters with `_`.
- **Angular Component Standards (Angular Latest)**:
  - 100% Standalone components, directives, and pipes (`bootstrapApplication` in `src/main.ts`).
  - Do **not** set `standalone: true` or `changeDetection: ChangeDetectionStrategy.OnPush` explicitly when using modern Angular defaults.
  - Native control flow only (`@if`, `@for`, `@switch`). Never use `*ngIf`, `*ngFor`, or `*ngSwitch`.
  - Signal-based inputs and outputs: use `input()`, `output()`, and `model()`. Never use `@Input()` or `@Output()` decorators.
  - No `@HostBinding` or `@HostListener` decorators: configure host bindings inside the `host` metadata property of `@Component` or `@Directive`.
  - Prefer Signal Forms (`@angular/forms/signals`) or Reactive Forms over Template-driven forms.
  - Do not use `ngClass` or `ngStyle`; use native `class` and `style` bindings.
  - Do not import `CommonModule`; import only specific required pipes/directives (e.g., `AsyncPipe`, `DatePipe`).
  - **NG-ZORRO Nullable Inputs**: Never pass `?? undefined` to NG-ZORRO inputs (such as `[nzDescription]`). Always coalesce optional values with `?? null`.
- **Reactive State Management (Signals)**:
  - Fine-grained reactivity using Angular core signals (`signal()`, `computed()`, `linkedSignal()`).
  - Feature and global state management via `@ngrx/signals` (`signalStore`, `withState`, `withComputed`, `withMethods`, `rxMethod`).
  - Never mutate signal values in place; use `.update()` or `.set()` with pure transformations.
- **Accessibility (a11y) & Angular Template Rules (`@angular-eslint`)**:
  - Strict WCAG AA and AXE compliance across all templates (semantic HTML, keyboard focus management, ARIA roles/labels, color contrast).
  - **Form Label Association (`@angular-eslint/template/label-has-associated-control`)**: Every `<label>` MUST explicitly link to a form control via `for="unique-id"`:
    - Pair `<label for="unique-id">` with `id="unique-id"` on native controls (`<input>`, `<select>`, `<textarea>`), or wrap the native control directly inside `<label>`.
    - Pair `<label for="unique-id">` with `nzId="unique-id"` (and `id="unique-id"` where `nzId` is unsupported) on NG-ZORRO controls (`nz-select`, `nz-date-picker`, `nz-range-picker`, `nz-time-picker`, `nz-input-number`, `nz-switch`, `nz-cascader`, `nz-tree-select`, `nz-autocomplete`, `nz-slider`, `nz-rate`, `nz-checkbox-wrapper`, `nz-radio-group`), keeping custom selectors registered under `controlComponents` in `eslint.config.js`.
    - Never use `<label>` for read-only captions, static display values, or badges—use `<span>` or `<div>`.
- **Strict Backend-Driven Localization (i18n — 5 Supported Locales)**:
  - **Zero static frontend `i18n` JSON files**: Never create or hardcode translation JSON files in `web-frontend`.
  - All UI and domain strings come exclusively from **`web-api` database seeders** across the **5 supported locales**: `it-CH`, `de-CH`, `fr-CH`, `en`, `it-IT`, consumed via `TranslatePipe` (`'KEY' | translate`) or `I18nService`.
  - **Spec Verification Snapshots**: `*-i18n.spec.ts` files read read-only dictionary snapshots exported by `web-api` Release builds at `../web-api/docs/i18n/{it,en,de,fr}.json` via `src/testing/seeded-dictionaries.ts` (`I18N_DICTIONARIES_DIR` overrides the path). New translation keys must be seeded in `web-api` (`Persistence/Seeding/Data/`) and exported there—never authored in `web-frontend`.
  - **TranslatePipe Parameter Hygiene**: Never pass `null` or `undefined` inside `TranslatePipe` interpolation maps (`Record<string, string | number>`); coalesce with `?? ''` or `?? 0`.
- **Security & Secret Hygiene**:
  - Never commit credentials, secrets, or API keys. In specs, always import `TEST_PASSWORD` from `src/testing/credentials.ts`.

---

## 3. Static Verification Gates & CI-Only Test Policy

Run all frontend commands with `pnpm` (`pnpm.cmd` on Windows). Never use `npm` or `yarn`.

```bash
# Install dependencies (frozen lockfile)
pnpm install --frozen-lockfile

# Production Build (AOT, strict budgets, zero warnings)
pnpm run build

# Code Formatting (Prettier)
pnpm run format:check
pnpm run format

# Static Analysis & Linting (ESLint, angular-eslint, typescript-eslint — zero warnings)
pnpm run lint

# Type Checking (Application & Test Specs — verifies tests compile without executing them)
pnpm exec tsc --noEmit -p tsconfig.app.json
pnpm exec tsc --noEmit -p tsconfig.spec.json

# Backend OpenAPI Contract Synchronization & Design Tokens
pnpm run api:contract
pnpm run tokens:check
```

- **Code Coverage Target**: **>= 90% (targeting 100%)** across unit/component (Vitest) and E2E (Playwright) tests covering happy paths, edge cases, validation, and error branches.
- **STRICT CI-Only Test Execution**: Agents must write thorough `.spec.ts` and E2E test files and verify they compile cleanly via `pnpm exec tsc --noEmit -p tsconfig.spec.json` and `pnpm run lint`, but **MUST NEVER execute test suites locally** (`pnpm test`, `pnpm run test:ci`, `ng test`, `vitest`, and `playwright` runs are strictly forbidden locally). All test execution is delegated exclusively to **GitHub Actions CI**.

---

## 4. Database Integration, Git Worktrees & Parallel Execution Protocol

- **Backend Database Policy**: Local development and tests use **SQLite** (never require PostgreSQL locally); **PostgreSQL** is reserved for CI, Docker, and production. Keep wire DTOs in `src/app/data-access/` aligned with `../web-api/docs/api/openapi.json` (`pnpm run api:contract`).
- **Isolated Worktrees Only**: Always branch an isolated `git worktree` from `dev` (e.g., `git worktree add ../wt-<slice> -b feat/<slice> dev`). Never work or commit directly on `main` or `dev`.
- **Local Merge, Zero PRs**: Never open Pull Requests (`gh pr create` is forbidden). Once `pnpm run lint`, `pnpm run build`, and `tsc --noEmit` (`tsconfig.app.json` & `tsconfig.spec.json`) pass with zero warnings in the worktree, merge locally into `dev` from the primary repo root (`git checkout dev` -> `git merge --no-ff <branch>`), then remove the worktree (`git worktree remove ../wt-<slice>`) and delete the local feature branch (`git branch -d <branch>`).
- **NEVER Run `git push`**: Stop after merging into local `dev`. The developer reviews and pushes manually.
- **Issue Hygiene**: Close completed GitHub issues via `gh issue close <number>` with a concise English summary.
- **Parallel Multi-Agent Safety (Claude Code & Gemini CLI)**:
  - Each agent operates in its own dedicated `git worktree` and modifies only its assigned vertical slice/feature module.
  - Follow existing reference implementations in the repo rather than inventing new patterns or folder structures.
  - Keep changes minimal and strictly scoped to the assigned task.
  - Update `.claude/session-state.md` or `AI_HANDOFF.md` **only if explicitly asked**, recording ready DTOs, routes, and required backend translation keys.
