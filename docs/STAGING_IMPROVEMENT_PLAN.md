# Mobius four-hour staging improvement plan

Reviewed November 23, 2026. Target [mobius-staging](https://mobius-staging.dev40.workers.dev) and its staging D1 and R2 resources. Build and deploy only the staging environment. Budget the final 15 minutes of each hour for Cloudflare verification and record the git SHA, Worker version, checks run, and any failed or blocked checks.

## 0:00–1:00 — Make staging safe and repeatable

**Goal.** Deploy the current application to a staging workspace with verified access and the intended Cloudflare bindings.

- Start from current upstream `main` and reconcile the six existing local edits there. The reviewed checkout predates the mobile and Terp Hero changes already present upstream. Its lockfile audit flagged `react-server-dom-webpack` as critical and `next` as moderate. Upstream includes the React update. Re-run the audit on that baseline and evaluate the pending Next patch with the Vinext build and tests. [React advisory](https://github.com/advisories/GHSA-xqc2-xf4c-x3h3) · [Next update PR](https://github.com/ErikWilliams-dev40/morbius/pull/19)
- Restrict the shared workspace to staging staff using its own Access audience and check the `workers.dev` entry as well as any configured staging hostname. The deployed `open` mode gives signed-out visitors build, approval, and management permissions for every company. Keep test records synthetic and verify access before adding provider credentials or importing data. [Access implementation](../lib/access.ts#L57)
- Scope the provisioning check to staging. The current whole-file scan blocks staging on the production placeholder. Use `CLOUDFLARE_ENV=staging` at build time, apply local Sites binding defaults only where needed, and make the staging deploy and dry run use the same packaged configuration. The generated staging config currently contains duplicate `DB`, `BUCKET`, and cron entries, while the explicit-config Wrangler dry run resolves the intended bindings. Confirm the staging CI environment and base URL. [Staging workflow](../.github/workflows/staging-deploy.yml#L118) · [Vite config](../vite.config.ts#L14) · [Cloudflare Vite deployment](https://developers.cloudflare.com/workers/vite-plugin/reference/migrating-from-wrangler-dev/)

**Done when.** The candidate passes the audit, local checks, and Wrangler dry run with exactly the staging D1 and R2 bindings and one cron. The staging version serves Terp Hero, signed-out requests cannot read workspace state, and an authorized test user can load `/api/mobius/state`. Record an authenticated API check alongside the shell check so a `200` from the app shell or Access login page cannot pass by itself. Keep the candidate pending if staging Access or deploy credentials are unavailable.

## 1:00–2:00 — Make build failures recoverable

**Goal.** Keep a single active build and make recoverable failures stop blocking the queue.

- Give transient provider poll errors a bounded retry interval and clear the stale error once polling recovers. Handle definitive cancellation outcomes, including a provider response that no longer exists. When a submission has no tracking ID and the outcome is unknown, preserve the occupied slot and existing manager confirmation flow. [Queue worker](../lib/server.ts#L352) · [Cancellation route](../lib/server.ts#L751)
- Add structured Worker logs for retry, cancellation, and recovery with job ID, state, and a sanitized failure category. Keep prompt and prototype contents out of those events. Add targeted regression checks for temporary poll failure, a missing provider response, and the next job advancing. [Existing workflow checks](../tests/workflow.test.mjs)

**Done when.** Mocked provider checks and local workerd pass. On the resulting staging version, queue two sample projects, close the workspace, and observe the actual minute cron generate one R2-backed preview per project in order. Verify cancellation and queue progression with a staging fixture. Record live AI recovery separately if staging provider credentials are available. [Cloudflare cron testing](https://developers.cloudflare.com/workers/configuration/cron-triggers/#test-cron-triggers)

## 2:00–3:00 — Cut polling and make load errors actionable

**Goal.** Reduce requests per open tab and help users recover without losing their place.

- Replace overlapping five-second state and detail polling with a single in-flight refresh cycle. Suspend polling in hidden tabs, slow it down when idle, and refresh on focus and after a successful mutation. Prevent older responses from replacing newer project state. [Workspace refresh](../components/workspace.tsx#L176)
- Preserve HTTP status when Access, a proxy, or the Worker returns a non-JSON response. Distinguish expired sign-in, denied access, and temporary failure. Give failed refreshes a retry action and keep mutation errors visible until the user retries or dismisses them. [API client](../lib/client.ts)

**Done when.** Deploy to staging and use browser network tools to verify that an idle visible tab makes at most two requests per minute per polled route, a hidden tab stops making background requests, and a resumed tab refreshes. With a slow network, switch projects and confirm that the selected project stays correct. With expired sign-in or an interrupted response, confirm that retry or sign-in restores the view and that network errors leave unsent form text available.

## 3:00–4:00 — Make review decisions reliable and check the full flow

**Goal.** Keep feedback, approval, and handoff consistent when multiple reviewers act on the same project.

- Make “Request changes” atomic with its feedback and activity entries. The route checks the version before a D1 batch but ignores whether the guarded update succeeds, so a concurrent upload or enqueue can leave a misleading decision record. Return `409` with a refresh prompt and no decision entries if the version is stale. Keep ordinary feedback on historical versions available. [Feedback and approval routes](../lib/server.ts#L1035)
- Run the final staging smoke in desktop and mobile viewports with requester and approver test accounts. Create a request, generate a sample, upload HTML, leave feedback, approve, upload a revision, reapprove, and export the handoff. Verify that the revision clears prior approval, stale decisions fail cleanly, and the handoff contains the current digest. If approved staging GitHub credentials and a sandbox issue are available, check issue linking and publication there. [Publication route](../lib/server.ts#L1176)

**Done when.** The final staging Worker passes the two-reviewer regression and browser smoke. Record the deployed version, the preceding staging version for rollback, and any checks blocked by credential or fixture availability.

## Review baseline

- Formatting, lint, typecheck, all 39 built tests, and the bundled rope animation verifier passed. The staging build and Wrangler dry run passed. Local workerd with isolated D1 and R2 passed the scheduled sample queue, preview, upload, feedback, approval invalidation, handoff export, and invitation revocation checks.
- The existing staging Worker returned `200` for the shell and workspace state and `404` for nonexistent previews and invitations. Wrangler reported no pending staging D1 migrations. The live state reported AI and GitHub as unconfigured. No new Worker version was deployed during the review.
- Follow-up work outside the four hours includes verified-email invitations, which currently work as transferable version links, and retry-safe GitHub publication, which currently posts before recording success in D1. Also check GitHub Development view latency as repository assignments grow. It runs sequential GraphQL batches and then fetches metadata for every result. [Invitation handler](../lib/server.ts#L530) · [Publication order](../lib/server.ts#L1192) · [GitHub discovery](../lib/helix/worker/github/projects.ts#L417)
