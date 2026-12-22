# AGENTS.md

Instructions for contributors and coding agents working in `jiangfengwhu/atd-v1`.

## Pull Request 规范

- 本仓库所有 Pull Request 的**标题**与**描述**均须使用**中文**编写。
- 创建 Pull Request 时，必须遵循 `.github/PULL_REQUEST_TEMPLATE.md` 中的模板结构，完整填写变更摘要、改动内容与验证情况。

## Prerequisites

- **Node.js 22** (matching `.github/workflows/ci.yml`).
- No Cloudflare credentials or secrets are required for local verification; D1 migrations and Playwright E2E tests run entirely against local Wrangler state.

## Local Verification Commands

Run the following commands in order to match the `verify` job in `.github/workflows/ci.yml`:

```bash
npm ci
npm run typecheck
npm run build
npm run db:migrate:local
```

> Note: CI runs `npm ci --no-audit --no-fund` for faster non-interactive installs; `npm ci` produces the same `node_modules` tree from `package-lock.json`.

### Playwright End-to-End Tests

To run the full Playwright E2E test suite locally (matching the `e2e` job in `.github/workflows/ci.yml`):

```bash
npm run test:e2e
```

If Playwright Chromium is not yet installed in your environment (and no system Chromium binary is available), install it first:

```bash
npx playwright install --with-deps chromium
```

`playwright.config.ts` automatically builds the client, applies local D1 migrations, and starts a local Wrangler dev server at `http://127.0.0.1:8787`. Failure artifacts (traces, screenshots, videos) are written to `test-results/`.

## CI Workflow Overview

`.github/workflows/ci.yml` runs on GitHub-hosted `ubuntu-latest` runners:

- **`verify`**: Runs automatically on every pull request (`opened`, `synchronize`, `reopened`, `labeled`), every push to `main`, and `workflow_dispatch`. Executes `npm ci --no-audit --no-fund`, `npm run typecheck`, `npm run build`, and `npm run db:migrate:local`.
- **`e2e`**: Runs after `verify` succeeds on every push to `main`, on `workflow_dispatch`, and on pull requests that have the `run:e2e` label. Uploads `test-results/` as a workflow artifact on failure.
- **Concurrency**: New pushes to an open pull request cancel superseded in-progress runs for that pull request; runs on `main` are never cancelled.

## Guardrails

- Do not modify existing `.github/workflows/autodev-*.yml` workflows unless explicitly instructed.
- Do not weaken checks in `package.json` or `playwright.config.ts`.
