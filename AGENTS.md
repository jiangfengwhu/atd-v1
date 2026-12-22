# AGENTS.md

Guidelines for developers and coding agents working in `jiangfengwhu/atd-v1`.

## 仓库协作规范

### Pull Request 规范

- 本仓库所有 Pull Request 的**标题**与**描述**均须使用**中文**编写。
- 创建 Pull Request 时，必须遵循 `.github/PULL_REQUEST_TEMPLATE.md` 中的模板结构，完整填写变更摘要、改动内容与验证情况。

## Setup

1. Install dependencies (this also runs `npm run prepare` to configure Husky Git hooks):

```bash
npm ci
```

2. Apply local D1 database migrations if running the Cloudflare Worker locally:

```bash
npm run db:migrate:local
```

## Available npm Scripts

All commands below match `package.json`:

- `npm run dev` — Build the client bundle and start the local Cloudflare Worker (`wrangler dev --port 8787 --ip 127.0.0.1`).
- `npm run dev:client` — Start the Vite frontend dev server.
- `npm run build:client` — Build the Vite client bundle.
- `npm run build` — Build the production bundle (`vite build`).
- `npm run typecheck` — Run strict TypeScript typechecking (`tsc --noEmit`).
- `npm run lint` — Run Biome linting, formatting, and import checks in strict mode (`biome check .`).
- `npm run lint:fix` — Apply safe Biome lint and formatting fixes (`biome check --write .`).
- `npm run format` — Format files with Biome (`biome format --write .`).
- `npm run format:check` — Verify formatting without modifying files (`biome format .`).
- `npm run prepare` — Install Husky Git hooks (`husky`).
- `npm run db:migrate:local` — Apply local D1 migrations (`wrangler d1 migrations apply DB --local`).
- `npm run test:e2e` — Run Playwright end-to-end tests (`playwright test`).

## Local Verification Commands

Before committing or opening a pull request, run the following checks locally to match `.github/workflows/autodev-agy.yml`:

```bash
npm run typecheck
npm run lint
npm run format:check
npm run build
npm run test:e2e
```

All checks must exit with code `0`.

## Pre-Commit Hook Rules

- Git commits trigger `.husky/pre-commit`, which runs `npx lint-staged`.
- `lint-staged` executes `biome check --no-errors-on-unmatched` on staged `.ts`, `.tsx`, `.js`, `.jsx`, `.json`, and `.css` files.
- Never bypass hooks with `git commit --no-verify` or globally disable core Biome lint rules in `biome.json`.
- If a commit is blocked by formatting or fixable lint errors, run `npm run lint:fix` (or `npm run format`), review the changes, re-stage them, and commit again.
