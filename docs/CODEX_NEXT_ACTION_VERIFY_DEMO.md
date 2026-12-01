# Codex Next Action — Verify PIXEL AI Office Demo Screens

Work only in repository `dldltmfzz/lecture-crm` on branch `pixel-ai-office/phase0-readiness`.

## New files added
- `apps/web/app/(dashboard)/office/tasks/new/page.tsx`
- `apps/web/app/(dashboard)/office/tasks/[taskId]/page.tsx`

The first is a client-side DEMO ONLY task instruction form. The second is a DEMO/SAMPLE detail page showing a sample 60-minute lecture outline, workflow preview, review criteria and disabled representative approval controls.

These screens are intentionally not connected to Supabase or an AI provider. Do not claim that a task was persisted or that an AI agent/reviewer executed.

## Required next work
1. Confirm branch and clean/expected working tree; preserve existing user changes.
2. Inspect both new route files and existing dashboard layout, sidebar/navigation and route conventions.
3. Run the repository's actual install, typecheck, test, lint and build scripts. Prefer existing lockfile and pinned package manager.
4. Fix only errors introduced by these new files. Do not refactor unrelated modules.
5. Check that `/office/tasks/new` and `/office/tasks/DEMO-example` are behind the existing authenticated dashboard layout.
6. Confirm the new task card link opens the detail route.
7. Verify keyboard accessibility, labels, form validation and mobile layout.
8. If browser tooling is available, capture screenshots of both routes. Otherwise report that browser verification was not possible.
9. Do not run Supabase migrations, modify production data, change RLS/grants, connect paid AI APIs, or deploy.
10. Report actual command output, files changed and any blocker.

## After verification
Prepare (but do not apply) a reviewed additive schema proposal for task/task_runs/reviews/approval_requests/task_events, reusing existing profiles, audit logs, permissions and notification patterns where appropriate. First reconcile the 23 remote migrations with the missing canonical SQL source and confirm backup/PITR. Do not create duplicate auth/profile/permission tables.

The first real AI workflow remains:
representative instruction → 60-minute lecture draft → independent reviewer → up to 3 revisions → representative approve/request changes/hold → audit history.
