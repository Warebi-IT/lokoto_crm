# API Rules

## Logging

`apps/api/src/logging`. `new Logger(Thing.name)` picks up `ContextLogger`. **Never
`console.log`.** Format follows `NODE_ENV` and is not configurable.

- **One object, not extra arguments** — `logger.log({ message: "Saved", userId })`;
  Nest prints a line per argument.
- **Errors pass the stack second** — `logger.error({ message }, err.stack)`. Passing
  the error object drops the trace.
- **Never log headers, query strings, or bodies** — cookies and personal data.
- **`LoggingModule` stays first in `AppModule`'s imports**, and Better Auth routes log
  via its own `middleware` option — it mounts before `MiddlewareConsumer`, so
  `/api/auth/*` never reaches ours.
- `requestId` from `RequestLoggerMiddleware` via `AsyncLocalStorage`;
  `UserContextInterceptor` adds `userId`. Prisma statements are opt-in
  (`PRISMA_LOG_QUERIES`).

## Intelligence never lives in the API

The API serves HTTP, auth, tRPC and the mailbox sync. It does **not** research, enrich,
score, summarise, match identities or decide anything about a person or company — not
as a fallback, not behind a flag. That is the eve agent in `apps/agent`, which owns
the vendor clients, the confidence model and the writes.

Nest's half is to report *that something happened*: `AgentTriggerService` writes an
`AgentTask` row. A row, not an HTTP call — the agent already leases from that table,
so the row survives the agent being down.

About to add a vendor client to `apps/api`? You want `apps/agent/agent/lib`. One
documented exception, for timing: the exchange-rate fetcher, below.

## One organization is one agency, and it is a tenancy boundary

Several rental agencies share one database. Each is a Better Auth `organization` row,
and each sees only its own records.

- **The scope is a Prisma extension**, `tenantScope` (`packages/db/src/tenant.ts`). For
  the models in `TENANT_MODELS` it adds `organizationId` to the `where` of reads,
  updates and deletes, stamps it on `create`, `createMany` and `upsert`, and refuses a
  write that names another organization.
- **The active organization travels in `AsyncLocalStorage`.** `AuthMiddleware` sets it
  for tRPC, `TenantInterceptor` (`logging/tenant.interceptor.ts`) for Nest controllers,
  and both answer 403 to a signed-in user who belongs to none. Crons and the mailbox
  sync call `runInTenant` themselves.
- **A new business table carries `organizationId`**, joins `TENANT_MODELS`, and gets a
  two-agency isolation test (`test/tenancy.spec.ts` is the model).

What the extension does **not** cover, so the service has to:

- **No active organization means no filter.** `runUnscoped`, or a call outside any
  scope, reads every agency.
- **Child tables have no `organizationId`** (`ContactDocument`, `IncidentDocument`,
  `IncidentDamageAnnotation`, `RentalContractDriver`, `RentalContractMileageRule`,
  `VehicleMileageEntry`, among others). Addressing one by id is unscoped: check the
  parent through a scoped model first.
- **A foreign key is not checked.** `contactId` or `rentalContractId` from the client is
  accepted even when the row belongs to another agency. Read it scoped before writing.
- **Nested writes and nested reads are not rewritten**, and neither is `$queryRaw`: put
  `requireTenant()` in the SQL.

Several services do not yet do this; [`lokoto-v1-ecarts.md`](https://github.com/Warebi-IT/lokoto_crm/blob/documentation/specifications/lokoto-v1-ecarts.md),
on the `documentation` branch, lists them.

### Membership and the active agency

- **A company is created by `workspace.create`**, behind `UserMiddleware`
  (`WorkspaceCreationService`). Who may: `mayCreateOrganization` (`@crm/auth`), that
  is `SIGN_UP_OPEN=true` or an address in `ALLOWED_SIGN_IN`. An invitation lets a
  person in but never lets them create a company.
- **One transaction, one advisory lock per user** (`workspace-create:<userId>`): a
  person who already has a membership gets a 409, so a double click makes one company.
  The id is a random UUID; the slug comes from the name, with `-2`, `-3` on a
  collision, retried on a unique violation. The creator is `owner`, agent off, no
  `AgentTask`, and the row is audited `ORGANIZATION_CREATED`. 5 creations per IP per
  hour, counted in `rateLimit` under a hashed key.
- **Sign-in never creates an organization.** `resolveActiveOrganization` only returns
  the person's membership; someone without one lands on `/join`.
- **There is no company code any more.** The `joinCode` column stays, unused.
- **Everyone else joins by invitation** (`src/team`). `team.invite`, `invitations`,
  `resend`, `cancel` and `remove` sit behind `AuthMiddleware` and `team.manage`, and
  every query filters `organizationId` itself: `Invitation` and `Member` are not in
  `TENANT_MODELS`. One active invitation per address and company, under an advisory
  lock on the pair; 20 sends or resends per company per day; 7 days of validity, which
  a resend restarts. The id is 24 random bytes, the link `APP_URL/invitation/<id>`.
- **The link alone gives nothing.** `team.invitation` is public and shows only the
  company name and the role, plus a state (valid, expired, cancelled, used, missing,
  and, signed in, wrong address, unverified address, already a member).
  `team.accept` locks the invitation row and the same per-user lock as
  `workspace.create`, checks a verified address equal to the invited one
  (case-insensitive) and that the person has no company yet, then creates the member,
  marks the invitation accepted and points the sessions at the company.
- **Removing access** deletes the member row, cancels that address's pending
  invitations in the company and deletes the person's sessions. Membership is resolved
  on every request (`AuthMiddleware` for tRPC, `TenantInterceptor` for files), so the
  next call is refused either way. Contracts, payments and audit rows stay.
  Nobody removes themselves, and only an owner removes an owner.
- **`workspace.members` says, per row, what the viewer may do**: `assignableRoles`
  and `removable`, from the same rules the service enforces.
- **One company per person in V1.** Existing double memberships are left as they are.
- **A request runs in `session.activeOrganizationId`** when the user is a member of it,
  otherwise in their oldest membership (`resolveRequestOrganization`).
- **A new session starts on the oldest membership**, and there is no agency switcher.
- **`workspace.membership` and the mailbox sync ignore the session** and use the oldest
  membership. For a member of two agencies the gate's slug and the data can disagree,
  and the app then answers 404. Treat one agency per user as the supported case.
- **Permissions come from `@crm/auth`** — `canRenameWorkspace`, `canChangeRole`,
  `canManageCurrency` — per organization, enforced by the service *and* used to disable
  the UI control. **The last owner cannot be demoted**, with `FOR UPDATE` on the owner
  rows before counting. Business procedures (vehicles, contracts, payments) do not
  check the role: any member may call them.
- **Reads and writes go through tRPC**, not `authClient.organization.*`.
- **The website is optional**, at onboarding and in settings. An empty value stores
  `null` and queues nothing.
- **Onboarded state is `onboardedAt` inside the plugin's `metadata` blob**, not a
  column; `isOnboarded`/`markOnboarded` (`@crm/db/workspace`) are the only accessors,
  and `markOnboarded` preserves every other key.
- **The website queues the agent's `workspace-profile` task** and goes through
  `normalizeDomain`, rejecting null. Stored canonical, so re-saving uncanonically
  counts as a change and re-queues research.

### Verification before going online

`Organization.verificationStatus`: `NON_DEMANDEE`, `EN_ATTENTE`, `VALIDEE`,
`SUSPENDUE`, with `verificationReason` shown to the company.

- **The tool works from creation.** Only the public page and the marketplace wait.
- **`workspace.requestVerification`** (`agency.manage`) needs the phone, the address,
  and the NINEA or the RCCM; it moves `NON_DEMANDEE` to `EN_ATTENTE`. A suspended
  company cannot ask.
- **Lokoto decides with `bun run agency:verify <slug> <VALIDEE|REFUSEE|SUSPENDUE> [motif]`**
  (`src/workspace/agency-verification.ts`). It prints the database host, the name,
  the NINEA and the RCCM and waits for « oui ». A refusal needs a reason and returns
  to `NON_DEMANDEE`. Every decision is audited `VERIFICATION_STATUS_CHANGED`.
- **`updateProfile` refuses to turn the page or the marketplace on** unless `VALIDEE`.
- **Every public read checks it**: `agencyBySlug`, and `bookableWhere` for both the
  agency page and the marketplace. A suspended company is off the next request.
- **Renaming a verified company, or changing its NINEA or RCCM**, answers 409 unless
  the call carries `acceptReview: true`; then the status goes back to `EN_ATTENTE` and
  the page and the marketplace are turned off. The settings ask before sending it.
- **The migration set `VALIDEE` on every agency whose page or marketplace was on**,
  so nothing online went offline.

### Gates in `proxy.ts`

Join, then onboarding. `workspace.membership` is asked server-side every request: no
membership goes to `/join`, an owner or admin of an agency that is not onboarded goes
to `/onboarding`. There is no Context-key gate and no key form: the key is a row, set
in the database.

- **`getSessionCookie()` decides signed-in**; pages still resolve the real session via
  `requireSession()`. Gmail and Calendar are never required to use the app.
- **Nothing is cached in a cookie** — the fact reverts on a database reset while a
  year-long marker insists the gate passed. Cache in the API if cost ever matters.
- **An unreachable API fails open** (`unknown` lets the request through).
- **`/sign-in`, `/grant-access`, `/eve` are ungated.** A stranger may read `/sign-in`,
  `/a/*`, `/inscription`, `/invitation/*`, `/conditions` and `/confidentialite`;
  `/` joins them only when `IS_MARKETING` is set. `/grant-access` only redirects to `/`.
- **Sign-up open (`signUpOpen()` from `@crm/auth/sign-up-open`, no database import so
  the proxy can load it):** a stranger at `/` goes to `/inscription`. A member who opens
  `/inscription` goes to their agency. Closed, `/inscription` shows the presentation and
  "Les inscriptions ouvrent bientôt", and `/` goes to `/sign-in` as before.
- **Return paths:** `/sign-in?next=` takes an internal path checked by `safeReturnPath`;
  the auth guard refuses any external callback as well.
- **A person without an agency** lands on `/join`: their pending invitations, else the
  creation form when I2 allows it (`/inscription/entreprise`), else "Votre compte n’est
  rattaché à aucune entreprise".
- **`workspace.firstSteps`** (`team.manage`) feeds the "Premiers pas" card from real rows:
  a vehicle, the agency profile, a second member or a pending invitation, a verification
  request. The card hides itself once done and can be hidden per browser.
- **A code sign-in has no name**: `user.create.before` fills it from the address
  (`nameFromEmail`) so the greeting and the audit log never show an empty name.

### The name is also the URL

Served under the organization's slug (`/comp-ai/contacts`). **The slug is not the
boundary** — no query reads it; the scope is the active organization above.

- **The slug is the plugin's column**, written by `workspaceSlug(name)`
  (`@crm/db/workspace`) on rename and create, and unique across agencies. **Never
  derive it on read.**
- `RESERVED_SLUGS` prevents collision with a real route (a collision gets `-crm`).
- **The proxy is the only thing that puts the slug on.** Missing or stale slugs are
  redirected with the query string intact; `[slug]/layout.tsx` answers 404 when the
  slug is not the active organization's.
- `appPath` in `proxy.ts` is the one place `/` resolves for a signed-in user, which
  keeps every `callbackURL` correct without knowing about slugs.
- **Renaming moves the URL**, so `workspace-form.tsx` replaces the location onto the
  slug `workspace.update` returns.

## SSO is a row, not a deployment

An `ssoProvider` row via Better Auth's `sso` plugin, on Settings → SSO, because a
self-hoster's admin cannot redeploy.

- **OpenID Connect only** — issuer, client id, secret; endpoints from discovery. No
  SAML UI: it needs an X.509 cert and SP signing key we have nowhere to keep.
- `SsoService` passes the active organization (`requireTenant()`), never an input.
- **Management is tRPC (`sso.*`); signing in is `authClient.signIn.sso()`.**
- **`sso.signInOptions` is the one public procedure in the app.** Every other `sso.*`
  takes `AuthMiddleware` at the *method*, which is what leaves it open. A client
  secret is never read back out.
- **It is the API's answer, not the app's** — the API serves `/api/auth/*`.
- **An install with no Google, no Microsoft and no provider says so**, naming the
  variables; a read that *fails* falls back to offering Google.
- **A provider hides the social buttons, it does not disable them** —
  `/sign-in?method=google` and `?method=microsoft` still work, so a mistyped issuer
  cannot lock an admin out.
- **Signing in with an IdP does not cost you Gmail.** `needsMailboxGrant` (`@crm/auth`)
  walls only an account whose sign-in rows are *all* mailbox providers — Google,
  Microsoft, or both — and none of them granted. `mailboxGrantsNeeded` returns which,
  so `/grant-access` offers the button they can actually use.
- `ALLOWED_SIGN_IN` still decides who gets an account, in
  `databaseHooks.user.create.before`, for SSO sign-ups too.
- `organizationProvisioning: { disabled: true }` — an SSO account joins an agency by
  invitation, like everyone else.
- **When `SIGN_UP_OPEN=true`, SSO is off**: no public provider, registration and SSO
  sign-in refused by the auth guard, the settings entry hidden.

## tRPC is the data surface; REST is auth and health only

- **One router per module**, `*.router.ts` (the codegen glob), with
  `@Router({ alias })` and `@UseMiddlewares(AuthMiddleware)`. **No `AuthMiddleware`
  means public — there is no other guard.**
- **Routers are thin**: zod in, service call out; Prisma lives in `*.service.ts`.
- Services throw Nest's `HttpException` family; `DomainErrorMiddleware` maps them.
- **Filter, sort and paginate in Prisma.** List procedures take `listInput` and return
  `{ rows, total, facetCounts }`. Never filter a whole table in the browser; never
  interpolate `sort` into a field name — use `resolveOrderBy`.
- **`src/generated/server.ts` is generated *and committed*, and `build` must never
  regenerate it** — the generator needs GLIBC 2.39, newer than Vercel's build image.
  Only `check-types` and `dev` run it. If the app cannot see a new procedure, it has
  not run.

## Two mail providers, one pipeline

`apps/api/src/mailbox` is everything neither Google nor Microsoft owns:
`MailboxApiClient` (bearer GET, and the one place a status code becomes an outcome),
`SyncStateService` (the `MailboxSync` row), `MailboxTokenService`,
`MailboxMatchService`, `participants.ts`, `message-text.ts`, and
`ThreadWriterService`.

- **`ThreadWriterService.store` is the only writer of `EmailThread`, `EmailMessage`
  and the `EMAIL` activity.** Gmail and Outlook each parse their own wire format down
  to one `IncomingMessage` and hand it over; matching, threading, counting and
  stamping happen once. A second copy of that is how a rule like *reply before you
  create a company* comes to be true in one inbox and not the other.
- **A thread is keyed by RFC message id, not by the provider's thread id.** Root comes
  from `References` → `In-Reply-To` → own `Message-ID`, so a rep on Gmail and a rep on
  Outlook land on the same `EmailThread` for the same conversation. Graph only returns
  `internetMessageHeaders` when `$select`ed and not for every message, so Outlook falls
  back to `outlook-conversation:<conversationId>` — threading that still holds inside
  Outlook, just not across to Gmail.
- **`MailboxSync.source` is the discriminator** — `calendar`, `gmail`, `outlook`. Each
  provider's module only ever sees its own, and `sync/mailbox-sync.service.ts` is the
  one place that dispatches. One cron, one budget:
  `POST /internal/sync/mailboxes` (`/google` is kept as an alias so an existing
  deployment's cron keeps working).
- **Gmail is forward-only from a `historyId`, Outlook from a timestamp.** Graph has no
  mailbox-wide delta, so the Outlook cursor is the last `receivedDateTime` seen,
  re-read with a one-second overlap; `rfcMessageId` is unique, so the overlap costs a
  duplicate fetch and never a duplicate row.
- **Microsoft has no token-revocation endpoint.** `revoke` clears the columns and the
  UI says the consent itself is removed in the user's Microsoft account. Google's still
  posts to `oauth2.googleapis.com/revoke` and refuses to clear if that fails.

## Not every address on a thread is a person

`externalParticipants` (`mailbox/participants.ts`) is the one gate, discarding **us**
(allow-list domains, `User` table), **rep decisions** (`SuppressedContact`,
`SuppressedDomain`), and **addresses no human reads**.

- **`isMachineDomain` (`companies/domain.ts`) sits beside `FREE_EMAIL_DOMAINS`**;
  `domainFromEmail` returns null for both, and `companyForEmail` is the only path from
  address to company — so a caller ignorant of the rule still cannot create one.
  `.calendar.google.com` covers shared calendars, rooms and ICS feeds.
- **Matches the host, never a substring** — `calendar.acme.com` is a real company.
- **`isMachineAddress` also catches opaque local parts** (24 hex chars, UUIDs),
  deliberately narrow: a false positive is a real customer never filed.
- **It leaves no row** — a rep may still type these into quick-add; only the *inbox*
  is barred from deciding. `syncAttendees` filters the same addresses beside
  `attendee.resource`.
- **`isAutomatedAddress` is a separate list about the local part** (`sales@`,
  `noreply@`), which is why `support@acme.com` never becomes a lead.

## People on a deal

`DealContact` is the join, and `deals.attachContact` / `detachContact` /
`setContactRole` are the only ways to write it. `deals.contactOptions` is what the
picker reads.

- **A contact on a deal works at that deal's company**, enforced in the service and
  not merely by the picker — the same rule as `companies.setPrimaryContact`.
- **Attaching is an upsert and re-attaching keeps the role already there**, so a
  double click cannot blank what somebody typed.
- **Detaching removes the row, never the contact.** They stay in the CRM, on the
  company, with their history.
- **`role` is blanked to null, never stored as `""`** — `blankToNull`, as everywhere
  else.

## Deleting a record

A vehicle, a client or a rental contract with history is **archived**, never deleted:
`deletedAt` is set and the row disappears from every screen. Without history it is
deleted for real. An open rental (`RESERVED` to `LATE`, or `IN_DISPUTE`) refuses
both with `LOCATION_EN_COURS`.

- **The filter is a Prisma extension**, `packages/db/src/soft-delete.ts`, on
  `Contact`, `Vehicle` and `RentalContract`. It adds `deletedAt: null` to reads and
  updates. A `where` that names `deletedAt` itself, or a call inside `withDeleted()`,
  sees archived rows. `delete` and `deleteMany` are not filtered, nor are relation
  includes and `_count`: an issued invoice still reaches its archived contract.
- **History** means rentals, payments, invoices, incidents, maintenance or charges.
  `crm/record-removal.ts` holds `assertNoOpenRental` and `hasHistory`.
- **Uniqueness still counts archived rows.** A phone, an email or a plate held by an
  archived record is refused with a message that points to Paramètres → Corbeille.
  A public request from an archived client's phone restores that client.
- **The trash** (`trash.list`, `trash.restore`) is the Gérant's: Paramètres →
  Corbeille.
- **Every sensitive action writes `AuditLog`**: rate change, cancellation, archive,
  restore, deposit retention or waiver, dispute closing, late-fee decision, credit
  note, suspension lift, role change, anonymization and identity reveal. Write it
  with `recordAudit` (`audit/audit-log.ts`) inside the same transaction. The table
  is append-only: a Postgres trigger refuses `UPDATE`, `DELETE` and `TRUNCATE`,
  except the cascade when an agency is deleted. Never put a document number, a URL,
  a signature or a secret in `before`/`after`; `auditFields` drops them. `Activity`
  is the agency timeline and does not replace it.
- **Anonymizing a client** (`contacts.anonymize`, Gérant) erases name, phone, email,
  numbers and files, and keeps rentals and invoices. An issued invoice keeps its
  frozen `parties`: that copy is the legal document.

### When a client is deleted for real

A client without history is deleted, not archived. Then:

- **A deleted contact is suppressed by address**, or the sync recreates them from the
  next thread. `ContactsService.delete` writes `SuppressedContact`, and
  `externalParticipants` drops it like a `SuppressedDomain` — one filter covering
  contact creation, company auto-creation and attribution.
- **Keyed lower case.** `normalizeEmail` (`crm/values.ts`) is the one canonicaliser,
  on `contacts.create`, `.update` and the suppression; conflict checks and `allowAgain`
  match case-insensitively.
- **The address comes from the delete itself**
  (`tx.contact.delete({ select: { email: true } })`), not a read before it — and the
  404 is that statement's own `P2025` through `translate`.
- **Adding them back lifts the suppression** via `allowAgain` **inside the write's
  transaction**. Never automatic.
- **Clear `AgentTask` and `AgentEvent` yourself** — they carry `contactId`
  with no foreign key, so nothing cascades.
- **Recompute `lastActivityAt` on exactly the records the delete reached.**
  `ActivityStampService.targetsOf(where)` collects them *inside* the transaction (the
  evidence is what gets deleted); `recomputeMany` restamps. `recomputeAll()` is for a purge only.
- **Recompute after commit, logging rather than throwing** — the row is already gone,
  and a raised error makes the browser skip invalidation and retry into a 404.

### Identity documents

- **CNI and licence numbers are encrypted** with AES-256-GCM
  (`packages/db/src/identity-crypto.ts`), key derived from `BETTER_AUTH_SECRET` by
  HKDF. Reads return a masked value; `contacts.revealIdentity` gives the full value
  to the Gérant and writes `IDENTITY_REVEALED`. Search no longer matches licence
  numbers.
- **Files are private.** Identity documents, incident photos, signed contracts and
  invoices live in the private Blob store (`BLOB_PRIVATE_READ_WRITE_TOKEN`) and are
  served only by `GET /api/files/*` (`storage/private-files.controller.ts`), which
  needs a session and answers 404 outside the active agency. The API never returns a
  storage address. `bun run --filter=api files:migrate-private` copies old public
  files.
- **`bun run --filter=api identity:secure`** encrypts numbers still in plain text.
  After a secret rotation, set `PREVIOUS_BETTER_AUTH_SECRET` for that one run: it
  re-encrypts with the new key.

## Money

A deal is sold in one currency and reported in another, and **only `baseAmount` may
ever be summed**. The rules — `baseCurrency`, `countedWhere`/`pendingWhere`, frozen
rates, the supported currencies, the keyless feed, and why the fetcher is the one
documented exception to *no intelligence in the API* — are in **`docs/currency.md`**.
Read it before touching any amount, total, chart or rate.

## Freshness: invalidate the query, don't disable the cache

- **Invalidate in `onSuccess` through `useCrmCache()`** (`lib/trpc/cache.ts`), never by
  listing keys at the call site. Say what changed — `cache.deal(id)`,
  `cache.company(id)`, `cache.contact(id)`, `cache.activity()`. **A new mutation adds a
  call there, not a new list of keys.**
- **A deletion is `cache.removed(ref)`** — one wide fan-out, and the only place
  `refetchType: "none"` is right: the deleted record's `byId` query is still mounted
  while the sheet animates shut, so refetching reads a 404 into the closing sheet,
  while leaving it alone serves 30s of a dead record from cache.
- **`{ settle: "record" }`** for inline editors, so the field's spinner clears without
  waiting for the table.
- **Infinite queries need `pathKey()`, not `queryKey()`** — the latter stamps
  `{ type: "query" }` and silently cannot match `{ type: "infinite" }`.
  `activities.timeline` is read both ways.
- **`cache-manager` is per-value and opt-in**, not an interceptor;
  `AuthService.getProfile` is the model.
- **Background writes need polling, not invalidation** — `refetchInterval` while
  `PENDING`/`RUNNING`, via `isEnriching()` and `ENRICHMENT_POLL_MS`. **Lists poll too,
  not just the sheet.**
