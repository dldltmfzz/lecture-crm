# PIXEL AI OFFICE — Codex development handoff

Baseline: `344c89e4c5a6486739acb842e6f54656feee5a21` on `pixel-ai-office/phase0-readiness`, verified on 2026-12-06.
This is a development handoff, not an authorization to deploy or enable paid services.

## Start here

- Continue the existing monorepo. Do not recreate the CRM, replace the database, or change the hosting architecture.
- Use a local worktree or a separate development branch from the specified baseline/current branch. Preserve `main`. Review actual HEAD and uncommitted changes before editing.
- Next.js 16, React 19, TypeScript, Tailwind 4, pnpm 10.15.0, Turborepo, Supabase, OpenNext Cloudflare Workers.
- Existing Vercel integration may be stale. Do not alter provider settings or deploy. Check the actual repository configuration.
- The repository is public. Never commit private specifications, customer data, backups, credentials, or operational secrets.

## Existing verified components

- `apps/web/features/office/`: workflow, model provider, spend ledger, task store, authorization, organization, meeting and activity rehearsals, PPTX export, collaboration, executive assistant command/intake.
- `/office`: representative dashboard, 27 provisional staff slots, handoff and execution evidence, simulated meetings/actions, read-only voice/text briefing.
- `/office/tasks/trial`: gated 60-minute lecture intake, distinct draft/review roles, version-bound human decisions.
- `/office/tasks/trial/collaboration`: approved source -> deterministic PPTX creation/digest verification -> design approval -> source-bound promotional draft -> internal marketing approval. No external publication. Reproduces bytes from source; does not store the original binary.
- `/office/assistant`: newly implemented structured intake and unified project overview; current hologram commands still route only to existing read-only briefing modes. Integrate the new route; don't claim a fully integrated assistant yet.
- `docs/office-task-storage-review.sql`, `docs/office-ai-budget-review.sql`: reviewed development SQL, NOT applied production migrations.
- `tests/office-db/verify.sql`, `tests/office-db/engine-integration.cjs`: disposable PostgreSQL and simulated model integration.
- Verified full application build: https://github.com/dldltmfzz/lecture-crm/actions/runs/47039295213
- Verified previous collaboration engine: https://github.com/dldltmfzz/lecture-crm/actions/runs/47020525352
- Latest assistant-related engine run: https://github.com/dldltmfzz/lecture-crm/actions/runs/47039232315 (recheck scope; no dedicated project-list regression test yet).

## Immediate implementation order

1. Finish assistant integration: exact allowlisted commands to open the intake and project list; direct visible links; preserve local-only speech and explicit confirmation. No fuzzy commands that approve, spend, publish, or execute. Add dedicated project-console tests for stages, exact version, missing/unavailable results, sorting, owner scope, limit, and actual SQL/RPC projection. Verify intake idempotency and uncertain result recovery, and preserve original input across retries.
2. Build a working isolated local/staging vertical slice using synthetic records only. Run the real application with an isolated test database and simulated model transport. Verify authenticated representative UI and end-to-end task creation, execution, approval, actual PPTX file, design/marketing approvals, status refresh. Test duplicate submissions, stale versions, authorization, concurrent claim, cancellation, uncertainty and budget blocking. Make test/demo state unambiguously distinguishable from live state. No production data or keys in public CI.
3. Integrate the separately supplied cinematic SF design reference and meeting/movement prototype into the actual responsive app. Keep real controls, accessibility, reduced-motion support, and readable status. Do not simply use a static screenshot as a functioning interface. Preserve five business floors (4 roles each) and B1 security (7 roles), plus a separate executive assistant. Meeting, coffee, reporting and elevator movements must be labeled simulations until verified operational events exist. Never infer active work, attendance, rest or success from a timer, a lock or a missing record.
4. Implement durable job execution before paid activation. Review the current synchronous multi-call server action for Cloudflare timeout/disconnect risk; use a durable, bounded execution model with explicit authorization, conservative reservations, idempotency, atomic commits and manual reconciliation of uncertain results. Do not silently retry billable actions. Keep one proven workflow before expanding the number of agents.
5. Build evidence-based workload and performance views, with configurable priority/thresholds and no invented metrics. Expand design, marketing, customer care, accounting, and security modules incrementally. Preserve access boundaries and approval gates. Do not silently change policies.
6. Prepare a separate release review: secure complete production backup/restore verification, real schema reconciliation, server-side credentials, exact model pricing/caps, privacy assessment, local runtime/Worker verification and representative approval. Do not enable or deploy as part of this handoff.

## Verification commands

Run from repository root using the existing lockfile:
```sh
pnpm install --frozen-lockfile
pnpm verify:local
pnpm --filter @aileaders/web build
pnpm --filter @aileaders/web build:cloudflare
```
Use the existing isolated DB and engine workflow definitions to run disposable synthetic PostgreSQL tests. Build does not mean deploy. For browser testing, use a local authenticated synthetic environment, not production.

## Non-negotiable constraints

- Keep OFFICE_TRIAL_ENABLED, OFFICE_STORAGE_ENABLED and OFFICE_AI_ENABLED off for the operational environment until separate explicit release approval. Test fixtures may use isolated settings only.
- No paid calls, new billable resources, production DB mutations/migrations, production credentials, official deployment, main merge, publication, customer communications, payment/refund, contract/price/policy changes without separate approval.
- Existing operational backup is incomplete: a data-only snapshot is not a full restorable database backup. Synthetic restore tests do not prove production recovery.
- Write code and run tests; report exact changed files, commit/branch, test outcomes, what is still simulated, and blockers. Do not report a successful test, live deployment or autonomous worker unless actually verified.
- Make incremental, reversible changes. Prioritize a usable, end-to-end isolated first workflow over additional superficial dashboards.
