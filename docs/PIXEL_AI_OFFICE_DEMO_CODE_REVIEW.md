# PIXEL AI OFFICE Demo Screen Code Review

**Review date:** 2026-12-01  
**Branch:** `pixel-ai-office/phase0-readiness`  
**Scope:** New demo task instruction and detail routes only.  
**Review type:** Source inspection of GitHub files. No local runtime or browser test was performed.

## Files reviewed
- `apps/web/app/(dashboard)/office/tasks/new/page.tsx`
- `apps/web/app/(dashboard)/office/tasks/[taskId]/page.tsx`

## Findings

### Fixed during review
1. **Escaped newline in the task-detail link insertion (fixed).**
   - The JSX contained the literal characters `\n` between a paragraph and a Link element.
   - Replaced the literal sequence with an actual source newline.
   - Fix commit: `8d73535024f7e45b69684348398d512843cbbe39`.

### Design/implementation limitations (not bugs in demo mode)
2. **Task data is browser-local only.**
   - The create form stores its result in React state.
   - Reloading or navigating away loses the task.
   - The detail route renders a fixed sample outline; it does not load the form payload.
   - The UI labels this as DEMO and says DB/AI are not connected.

3. **No actual AI drafting or reviewer execution.**
   - The workflow is explanatory only.
   - No model provider, API, server action, background job or reviewer service is called.
   - No scores are fabricated; reviewer score is deliberately not shown.

4. **Approval controls are disabled.**
   - Correct for a demo without server-side authorization, persistence and audit events.

5. **No employee identities are invented.**
   - The demo uses a generic test employee label, not a finalized 27-person roster.

## Positive checks from source
- Both routes are nested inside the existing authenticated dashboard route group.
- Form fields have visible labels and native required validation for topic/audience/objective.
- Duration is fixed at 60 minutes.
- Detail page agenda totals 60 minutes: 5 + 10 + 10 + 15 + 12 + 8.
- Approval actions are disabled until a real workflow exists.
- UI includes explicit DEMO/SAMPLE warnings.
- No Supabase write, external messaging, payment or production action is present in these files.

## Not verified
- TypeScript compilation
- ESLint
- Unit/integration tests
- Next.js production build
- Authenticated browser rendering
- Mobile viewport behavior in a browser
- Actual route access under a logged-in session
- Cloudflare preview deployment

These require the repository to be checked out and commands run in the local Codex environment. Do not report them as passed.

## Recommended next action
Run the repository's pinned package-manager scripts on the preparation branch:
1. install dependencies if needed without changing lockfile unnecessarily
2. typecheck
3. lint
4. test
5. build
6. open `/office/tasks/new` and `/office/tasks/DEMO-example` in an authenticated local browser

After all checks pass, proceed to a reviewed additive data model proposal. Do not apply Supabase migrations until backup/PITR and canonical migration source have been confirmed.
