@AGENTS.md

# GEMINI.md — FatturaFacile Frontend (`web-frontend`)

Shared engineering and workflow rules for **Gemini (Antigravity CLI)** on **FatturaFacile** (`web-frontend` and `web-api`). Follow [AGENTS.md](AGENTS.md) for repository-specific Angular, NG-ZORRO-AntD, Signals, ESLint, and accessibility details.

## 1. Architecture & Patterns (`web-api` — .NET latest)
- **Principles:** Clean Architecture (`Domain <- Application <- Infrastructure / Api`), Clean Code, SOLID principles.
- **Core Stack:** CQRS with MediatR, Repository pattern, FluentValidation, AutoMapper, Serilog, RFC `ProblemDetails`, `HealthChecks`, API Versioning, Entity Framework Core.
- **No DDD:** Never introduce Aggregates (`AggregateRoot`), Domain Events, Outbox workers, `ValueObject` base classes, or DDD boilerplate.
- **Database:** **SQLite** for local offline development and tests; **PostgreSQL** for CI, Docker, and production.

## 2. Frontend Standards (`web-frontend` — Angular latest)
- **Stack & State:** Angular latest (standalone components, native control flow `@if`/`@for`/`@switch`, default `OnPush`) with **NG-ZORRO-AntD** (`ng-zorro-antd`) and **Signals** (`signal()`, `computed()`, `linkedSignal()`, `input()`, `output()`, `model()`, `@ngrx/signals`).
- **Package Manager & Hosting:** Use **`pnpm`** exclusively (never `npm` or `yarn`). Deployed on **GitHub Pages**.
- **Strict i18n Rule:** **Zero static frontend `i18n` JSON files.** All UI and domain texts must come exclusively from **backend API database seeders** across the 5 supported locales: `it-CH`, `de-CH`, `fr-CH`, `en`, `it-IT`.

## 3. Language & Code Quality
- **100% English:** Mandatory for all source code, identifiers, doc comments, inline comments, technical docs, branch names, and commit messages.
- **Static Analysis Gates (Zero Warnings):** `pnpm run lint` (ESLint / `@angular-eslint` / `@typescript-eslint`), `pnpm run build`, `pnpm exec tsc --noEmit -p tsconfig.app.json`, `pnpm exec tsc --noEmit -p tsconfig.spec.json`, `dotnet format` (`web-api`), and **Qodana Community**.
- **Code Coverage Target:** **>= 90% (targeting 100%)** across unit, component, and E2E tests.

## 4. Git, Worktrees & CI Workflow (Parallel Multi-Agent Safety)
- **Worktree Isolation:** Always work in an isolated **`git worktree`** branched from **`dev`** (`git worktree add ../wt-<slice> -b feat/<slice> dev`). Never work directly on `main` or `dev`.
- **Local Merge, Zero PRs:** Never open Pull Requests; merge locally back into **`dev`** (`git merge --no-ff <branch>`), then remove the worktree and local feature branch.
- **Never Run `git push`:** Never push automatically; the developer reviews and pushes manually.
- **Run Tests Locally First:** Write thorough tests, type-check them (`tsc --noEmit -p tsconfig.spec.json`) and **run them locally** (`pnpm test`, `playwright`, and `dotnet test` for backend changes) before merging into `dev`; **GitHub Actions CI** stays the final gate.
- **Issue Closure:** Close completed GitHub issues via `gh issue close <number>`.

## 5. Parallel Execution Protocol (Claude Code & Gemini CLI)
- Operate in a dedicated `git worktree` and modify only the assigned vertical slice/module.
- Follow existing reference implementations in the repository rather than inventing new patterns or folder structures.
- Keep diffs minimal and strictly scoped to the assigned task.
- Update `.claude/session-state.md` or `AI_HANDOFF.md` **only if explicitly asked**, noting ready contracts, DTOs, and translation seeders for downstream agents.
