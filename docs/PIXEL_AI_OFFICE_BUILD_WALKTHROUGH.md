# PIXEL AI OFFICE — Actual Build Walkthrough & Release Gates

**Updated:** 2026-12-01  
**Repository:** dldltmfzz/lecture-crm  
**Working branch:** pixel-ai-office/phase0-readiness  
**Purpose:** Show the actual build sequence, distinguish verified work from planned work, and prevent premature production coding.

## A. Current verified baseline

### Already completed
- Existing GitHub repository inspected.
- Existing main branch and latest known main commit identified.
- Preparation branch created: `pixel-ai-office/phase0-readiness`.
- Preparation documents committed to that branch:
  - `docs/PIXEL_AI_OFFICE_PHASE0_READINESS.md`
  - `docs/PIXEL_AI_OFFICE_DECISIONS_REQUIRED.md`
  - `docs/PIXEL_AI_OFFICE_FIRST_WORKFLOW.md`
  - `docs/PIXEL_AI_OFFICE_SUPABASE_RECOVERY_INSPECTION.md`
  - `docs/CODEX_PHASE0_EXECUTION_PROMPT.md`
- Supabase project restored and confirmed ACTIVE_HEALTHY.
- Read-only inventory completed: 17 public tables + 10 legacy_crm tables, all 27 listed tables have RLS enabled.
- Remote migration ledger contains 23 migrations.
- Read-only exact count check: public.profiles=1; legacy_crm.users=1; legacy_crm.courses=2; legacy_crm.options=34; other inspected tables=0.
- No schema/data/security changes were applied during inspection.

### Newly added demo UI (2026-12-01)
- Added `apps/web/app/(dashboard)/office/tasks/new/page.tsx` on the preparation branch.
- Added `apps/web/app/(dashboard)/office/tasks/[taskId]/page.tsx` with a clearly labeled sample 60-minute lecture outline, workflow preview, review rubric and disabled approval controls.
- Linked the generated in-browser demo task card to its detail preview route.
- This is a DEMO ONLY, browser-local form and workflow preview for the representative's 60-minute lecture task.
- It creates a temporary in-browser demo task card only. It does not write to Supabase, call an LLM, run reviewer AI, or persist approval/audit records.
- The route is expected at `/office/tasks/new` after the branch is checked out and the existing app runs locally. It has not yet been typechecked, linted, built, or browser-tested.

### Not yet completed
- No server-side PIXEL AI task orchestration has been implemented.
- No actual agent execution or reviewer AI workflow has been run.
- No local install/typecheck/test/lint/build has been run in this session.
- Cloudflare production runtime has not been independently verified.
- Supabase backup/PITR evidence has not been confirmed.
- Canonical SQL source files for the 23 migrations have not been recovered into Git.
- Full 100 operating rules and original STEP 2-1~144 decisions have not been recovered.
- Higgsfield visual assets have not yet been confirmed in the repository.
- External integrations have not been connected or tested.

## B. Actual build walkthrough

### Stage 1 — Stabilize the existing app (must happen first)
**What will be shown:** current login page, dashboard, existing CRM/program/finance/instructor routes.

Tasks:
1. Open the existing repository locally on the preparation branch.
2. Check working tree and exact commit.
3. Install dependencies with the pinned pnpm version.
4. Run web typecheck, tests, lint and local build.
5. Fix only reproducible failures; do not change business behavior casually.
6. Verify Cloudflare Worker runtime and route response independently.
7. Confirm backup/PITR and obtain canonical migration SQL history.
8. Produce a baseline report.

Exit gate: existing app can be run locally and tested; runtime, data recovery and deployment ownership are understood. No production deploy.

### Stage 2 — Build the first visible screen (UI only, synthetic data)
**Screen:** `/office/tasks/new` and `/office/tasks/[taskId]`.

The representative sees:
- Task title and brief
- Target learners
- AI skill level
- Learning objectives
- Required topics
- Practical exercise toggle
- Duration fixed to 60 minutes
- Special instructions
- Create task button

Task detail shows:
- Task ID
- Current status
- Assigned test agent
- Draft output
- Reviewer findings
- Revision count
- Representative actions: Approve / Request changes / Hold

Important: UI-only prototype must be visibly labeled DEMO and use synthetic data. Do not imply AI is actually executing.

Exit gate: representative can create and inspect a demo task; all actions are clearly marked as demo until backed by server-side workflow.

### Stage 3 — Connect real persistence
Use the existing Supabase project only after backup/PITR and migration source reconciliation are complete.

Review and approve a migration design for:
- task records
- task runs
- reviewer results
- approval requests
- task event/audit trail

Do not create duplicate profiles, auth, permissions or notifications if existing abstractions can be extended.

Use additive migrations, RLS, server-side permission checks, idempotency keys and synthetic test records.

Exit gate: task creation, state transitions and audit events persist and can be read back under correct roles.

### Stage 4 — Connect the drafting AI
- Select approved model/provider and cost limits.
- Store provider secrets only in server-side secret storage.
- Build a server-only task execution service.
- Draft the 60-minute lecture plan with all required sections.
- Validate that the agenda sums to exactly 60 minutes.
- Record model, run ID, timestamps, status and token/cost usage.
- Retry safely with bounded limits.

Exit gate: real provider execution creates a stored draft; mock and real runs are distinguishable.

### Stage 5 — Connect independent reviewer AI
- Use a separate reviewer role/configuration.
- Evaluate time total, objective alignment, learner level, exercise quality, sequence, omissions and classroom feasibility.
- Persist rubric version, score, findings and recommendation.
- Up to three revision cycles.
- If still below threshold, route to representative review.
- Reviewer must not self-approve its own draft.

Exit gate: a controlled test proves reviewer can identify an intentionally inserted defect and request correction.

### Stage 6 — Representative approval and audit
- Approve / Request changes / Hold.
- Approval is enforced server-side.
- Keep original draft, revisions, reviewer reports and decision history.
- No external messages, payments, refunds, contracts or public posts in this workflow.

Exit gate: complete task lifecycle is auditable and representative approval is required for final completion.

### Stage 7 — Expand the common AI office engine
Only after the first vertical slice passes:
- Agent registry
- Team/role permissions
- Work queue and assignment
- Priority scoring
- Workload balancing
- Agent-to-agent handoff
- Error recovery and replacement agent
- Daily/weekly reports
- Performance review

Do not create 27 final employee identities until the representative approves the roster.

## C. Visual walkthrough of the first workflow

1. **Representative instruction screen**
   Inputs: topic, audience, AI skill level, objectives, desired outcomes, topics, exercise yes/no, special requests, duration 60 min.

2. **Task created**
   System generates task ID and displays status RECEIVED.

3. **Assignment**
   Test-only Lecture Planning agent receives the task with limited permissions.

4. **Draft generation**
   AI produces a structured lecture plan and a 60-minute agenda.

5. **Independent review**
   Reviewer checks the rubric and marks PASS or REVISION_REQUIRED.

6. **Revision loop**
   Drafting agent revises; reviewer checks again; maximum 3 rounds.

7. **Representative decision**
   Representative approves, requests changes, or holds.

8. **Audit history**
   The full sequence, model runs, findings, revisions and approval are visible.

## D. Must-build items that are not yet built

### P0 — Must resolve before production data or schema changes
1. Verify a current Supabase backup/PITR restore point.
2. Recover and reconcile the original SQL source for all 23 remote migrations.
3. Verify Cloudflare Worker runtime, domain, environment bindings and logs.
4. Run local typecheck, tests, lint and build.
5. Correctly review existing SECURITY DEFINER function grants and RLS; do not mass-revoke.
6. Recover full operating rules (100) and STEP 2-1~144 original decision text.

### P1 — Must build for first real workflow
1. Server-side task orchestration.
2. Task/run/review/approval/audit persistence.
3. Test-only agent registry and scoped permissions.
4. Real LLM provider integration and cost limits.
5. Independent reviewer AI and revision loop.
6. Representative approval state machine.
7. Failure handling, idempotency and audit event history.
8. Integration tests using synthetic content.

### P2 — Must define before scaling to 27 agents
1. Final 27-agent roster and team allocation (older 20-person structure conflicts with 27 target).
2. Model/provider allocation and per-agent quotas.
3. Concurrent job limits, queue and retry budget.
4. Agent memory boundaries and official knowledge approval.
5. Performance scoring and appeal implementation.
6. Daily 21:00 report scheduler and alert delivery.
7. Immutable or tamper-evident audit retention strategy.

### P3 — Required before public/member service launch
1. Email + phone identity verification and member login.
2. Member tier access control.
3. Online course player, attendance tracking and 80% completion calculation.
4. Digital certificate generation and QR verification.
5. Customer inquiry channels (website/Kakao/email) with approval controls.
6. Payment/refund workflow safeguards and ledger integration.
7. Privacy consent, retention, deletion and access request workflows.
8. PWA installability and device-specific notification tests.
9. Accessibility, mobile responsiveness, load and security testing.
10. Legal review for privacy, copyright, terms and electronic contracts.

## E. Corrections and policy cautions
- The user rejected the member My Page after STEP 2-219; do not build a member My Page unless explicitly re-approved. A previous handover draft that described it as active should be corrected.
- PWA was later explicitly reconfirmed at STEP 2-220; build mobile web/PWA, not a separate native app.
- Paid advertising remains on hold.
- The 27-person roster is not final; use test-only agents.
- Employee termination policy STEP 2-255 remains unanswered.
- Existing AILeaders OS is the base product; do not create a parallel app.
- The 2026-09 Vercel handover is stale. Current source config targets Cloudflare Workers.
- No new project, paid upgrade, production deployment or DB schema change without explicit approval.

## F. Current progress status

| Workstream | Status |
|---|---|
| Existing repo inspection | Complete |
| Preparation branch and docs | Complete |
| Supabase restore | Complete |
| Read-only DB inventory | Complete |
| Security/performance advisor review | Complete, remediation pending |
| Backup/PITR confirmation | Not verified |
| Canonical migrations recovered | Not complete |
| Cloudflare runtime verification | Not complete |
| Local app tests | Not run |
| First workflow UI | Demo-only screen added; not yet tested |
| Task persistence | Not built |
| Drafting AI | Not connected |
| Reviewer AI | Not connected |
| Representative approval flow | Not built |
| 27-agent production roster | Not finalized |

## G. Immediate next action for Codex

1. Read all five preparation docs listed above.
2. Inspect the repository on `pixel-ai-office/phase0-readiness`.
3. Do not touch Supabase schema or production data.
4. Run local install and verification commands; report actual output.
5. Verify Cloudflare runtime without deploying.
6. Create a screenshot or local preview of the DEMO-only representative task instruction screen using synthetic data.
7. Stop and report any blocker before applying migrations or connecting paid AI APIs.

**Definition of progress:** A visible UI is not a completed workflow. A workflow is complete only when persistence, real model execution, independent review, representative approval, error handling and audit history all work and pass tests.
