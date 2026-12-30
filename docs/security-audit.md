# Jeff VA security baseline

Repository review of the web app and Worker on 6 December 2026. Deployment and provider settings were not inspected. Line references describe the baseline before hardening.

## Findings

1. **Browser Gmail credentials.** The Gmail module stores the access token, refresh token and expiry in account-scoped local storage, copies the access token to session storage, and keeps a live copy in memory. No Gmail token store in IndexedDB or cookies was found. Supabase's separately remembered session is also written to local storage and may contain Google provider fields returned during OAuth. See `04-gmail.js:58,80–138` and `01-core.js:638–689,1085–1110` under `src/frontend/js/modules`.

   - Reads through `readGmailCredentials` occur in credential saving, OAuth capture and renewal (`04-gmail.js:87,106,118`), token acquisition (`:787`), sync status, startup and scheduling (`:1175,1233,1306,1312`), Gmail API authorization and sync (`:1336,1361`), reminder readiness (`03b-notifications-and-reminders.js:714`), and automation configuration (`04b-background-follow-ups.js:76,129,177,194`).
   - The in-memory access token is read by Gmail compose/status flows and Gmail API headers (`04-gmail.js:419,446,475,513,570,594,788,906,1175,1306,1312,1334,1362–1365`), account and restore UI (`01-core.js:302,315,992`), reminders (`03b-notifications-and-reminders.js:539,608,713`), tab activation (`pages/06-shell-events.js:471,474`), application form readiness (`pages/07c-application-form.js:211`), and Wallet email preview (`pages/14-wallet-page.js:158`). Session storage's token copy has writes and removals but no corresponding token read in the app.
   - Manual sign-out removes the active account's Gmail copy (`pages/12-auth-startup.js:123–135`). The external Supabase sign-out callback reloads the app without going through that cleanup (`01-core.js:1120–1127`).

2. **Password authentication.** The main web form and Android sign-in call the Worker's login endpoint (`pages/12-auth-startup.js:30`, Android `WorkspaceRepository.java:107`). Password confirmation for clearing data creates a separate Supabase client and verifies the password directly (`01-core.js:1149–1163`). The public Supabase password service remains a separate enforcement boundary. Routing the app's UI through the Worker does not itself make the provider endpoint Worker-only.

3. **Throttling and denial of service.** The current five-attempt check is keyed by source IP, not by email, as is the separate 20-request check. Five unsuccessful or pending password attempts in five minutes can block that IP. A remote user on a different IP cannot block a specific victim's account through this Worker limit alone. People sharing an IP can be affected together. The earlier system overview should be corrected on this point. See `functions/api/login-activity.js:59–97,130–153`.

4. **Legacy workspace.** `wrangler.jsonc:36` selects D1. The Worker uses Supabase workspace branches if the environment selects another value (`functions/api/d1-workspace.js:7`, `functions/api/workspace.js:43–51,74–116`). In the repository SQL, `app_state` has owner RLS, and the onboarding tables have RLS and restricted grants (`src/backend/supabase/supabase-schema.sql:21–45,83–86`). Legacy RPCs check invitation hash, expiry, revocation, and submission status (`:212–235,308–345`). The D1 path also checks the currently active client at lookup and submission. Live SQL grants and applied migrations were not verified. D1 migrations and legacy recovery are separate from the public fallback.

5. **Browser policy.** The web asset CSP already has `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'self'`, and neither unsafe-inline nor unsafe-eval in `script-src`. Inline styles are allowed. `connect-src` permits a wildcard Google API origin in addition to explicit endpoints. `img-src` accepts HTTPS images to support remote content. See `src/frontend/_headers:3`; the personal local server carries a separate policy.

6. **File API.** Upload accepts PDF, Word, JPEG, PNG, WebP and generic binary MIME types, with a stream-enforced 25 MB cap. The declared MIME type is checked against the allowlist; bytes are not checked against the declared format. The Worker serves attachment responses with a stored content type or octet stream, private/no-store, and nosniff. The endpoint does not intentionally serve uploaded HTML or SVG inline. Legacy content is normalized to an allowed type on copy; existing metadata and browser-generated previews are distinct surfaces. See `functions/api/files.js:1–16,19–29,52–71`.

7. **Onboarding.** The public route accepts only invitation lookup and submission. Submission fields are explicitly allowlisted and D1 validates their contents. The invitation binds the write to a single client/account, expires, and is consumed by a successful submission. Public lookup returns the client's name and email to the invitation holder. No dedicated rate limit or manual D1 revoke action was found. Issuing another invitation replaces the old one, and inactive clients fail the D1 guard. See `src/backend/worker.mjs:33–40`, `functions/api/workspace.js:29–51`, and `functions/api/d1-onboarding.js:5–17,34–66`.

8. **Audit coverage.** Sign-in has dedicated activity records, background follow-ups have receipts, and scheduled backups have delivery coordination. These do not form a general append-only audit log. Manual Gmail sends, workspace and file deletion, manual exports, Gmail connection changes and invite management lack a consistent server audit entry. See `functions/api/login-activity.js:21–26`, `functions/api/background-follow-ups.js:120–204`, `functions/api/workspace.js:98–116`, `functions/api/files.js:52–55`, `functions/api/backup-download.js:3–22`, and frontend modules `04-gmail.js:900–919`, `05-backup.js:167–195`. Event history stored in the workspace is not equivalent to an append-only log.

9. **API identity and scopes.** Password login and token-authorized public onboarding are intentional pre-session routes. Remaining Worker API routes pass through Supabase bearer verification (`src/backend/worker.mjs:33–87`). Workspace reads/writes and file access use the verified account ID; login admin history has a separate privilege check. Some authenticated routes return deployment-wide status or shared provider information, so they are not account-scoped data operations. Gmail renewal accepts a browser-supplied Google grant after app session verification, and does not bind that grant to the signed-in mailbox itself (`functions/api/gmail-refresh.js:2–34)). Background Gmail authorization checks the mailbox before saving it (`functions/api/background-follow-ups.js:172–177`).

## Priorities

| Issue | Severity | Effort | Proposed fix |
| --- | --- | --- | --- |
| Persistent Gmail credentials, including possible OAuth fields in remembered sessions | High | Medium | Redact provider tokens from remembered sessions, move refresh custody to the existing encrypted Worker storage and keep interactive access short-lived. |
| Authentication defenses differ between the Worker and Supabase | High | High | Remove direct app password confirmation and enforce provider-side controls where supported. Verify Turnstile and MFA across both password and Google sign-in. |
| Public onboarding has no dedicated rate limit or explicit revoke | Medium | Medium | Add bounded attempts, a scoped revoke action, and tests for invitation assignment and expiry. |
| Files rely on MIME claims and existing metadata | Medium | Low | Preserve forced attachments, verify file signatures for supported formats, and return safe types independently of old metadata. |
| IP-wide lockout affects users on shared networks | Medium | Medium | Use graduated cooldowns with bounded delay and keep IP request throttling. |
| Legacy fallback can be enabled implicitly | Medium | Low | Put public fallback behind explicit opt-in. Keep legacy recovery and data intact. |
| Incomplete audit and incident controls | Medium | High | Add account-scoped audit records, new-device notices, and an authorized background-email kill switch. |
| Broad browser connection policy | Low | Low | Narrow the wildcard after verifying all browser integrations. |
| Backup and key rotation procedures need operational validation | Medium | Medium | Document recovery and rotation methods and verify them with isolated restore exercises. |

## Gmail rollout decision

The Android companion posts a client-held refresh token to `/api/gmail/refresh` (`android/project/app/src/main/java/com/jeffdigital/jeffva/WorkspaceRepository.java:315–317`). Keep that request contract during the web rollout.

The selected rollout requires one fresh Google consent from affected web users. The browser should send only the authorization code to the Worker. The Worker should exchange it, verify the Gmail address against the signed-in account, and encrypt the refresh token using the existing account-bound key. The cleanup and reconnect flow should ship together so affected users can resume background delivery.

### Manual steps for me

- Verify the popup flow with a test OAuth client before changing production. Register the calling origin under Authorized JavaScript origins. Pass that same origin as the redirect URI in the Worker’s code exchange. If Google rejects the exchange with a redirect URI mismatch, register the origin as an Authorized redirect URI and retry with a fresh code. Confirm the production client’s registration before enabling cleanup. See [Google’s code model guide](https://developers.google.com/identity/oauth2/web/guides/use-code-model) and [OAuth client setup](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid).
- Verify whether Android and the web app share a Google OAuth project before revoking old grants. Google revocation invalidates tokens across clients in that project. If they share it, leave automatic revocation off to preserve Android access and coordinate any manual revocation through [Google Account connections](https://myaccount.google.com/connections) before users authorize again. See [Google’s revocation documentation](https://developers.google.com/identity/protocols/oauth2/web-server#tokenrevoke).
