# Public career portal {#platform-admin-public-careers}

The public career portal is a separate, unauthenticated surface for candidates.
It is not mounted in the authenticated app shell and is not gated by the
Platform Admin permission tokens. It is documented here because the Platform
Admin boundary crosses it: HRIS accounts (including `platform@example.com`) are
rejected by candidate-only endpoints, and `CANDIDATE` accounts are rejected by
every internal page and `/api/v1` endpoint. The high-level surface tables are in
[Public career portal surfaces](#platform-admin-public-portal).

## Careers list page {#platform-admin-public-careers-list}

**Route** `/careers/[tenant]` · **Access** public, no session cookie · **Proxy**
exact public pattern in `proxy.ts` · **Reachable from** a direct public link.

**Fields.** Page title **Open positions** and description. Header action
**Candidate area** links to `/careers/[tenant]/me/profile`. Each OPEN vacancy
card shows the vacancy **title**, **company** name and optional **employment
type**, a three-line **description** preview and a **View details** link to
`/careers/[tenant]/jobs/[id]`. **Empty state**: **No open positions** with
**There are no published vacancies right now. Please check back later.** The `proxy.ts` public pattern requires the tenant segment to match
`[A-Za-z0-9][A-Za-z0-9_-]{0,31}`; a malformed slug such as `/careers/foo.bar` is
not treated as public and without a session cookie redirects **307** to
`/login?next=…`. A slug matching the pattern that resolves to an unknown or
non-`ACTIVE` tenant reaches the page and renders the 404 page.

**States.** Loading: the segment loading skeleton in
`src/app/careers/loading.tsx`. Empty: the empty card above (the seeded demo
baseline has zero published vacancies). Error: `src/app/careers/error.tsx`
boundary; a format-valid unknown/inactive tenant throws `NOT_FOUND` and renders
404 (malformed slugs are redirected 307 by the proxy before the page runs).
Disabled: no
mutating controls on this page. 403/401: never — the page is public.

## Job detail and application page {#platform-admin-public-careers-job}

**Route** `/careers/[tenant]/jobs/[id]` · **Access** public page; the apply form
appears only for a `CANDIDATE` session bound to the same tenant · **Reachable
from** **View details** on the list.

**Fields.** Title is the vacancy **title** with the **company** name; header
action **Back to jobs**. Card **Job description** shows the description,
optional **Requirements** section, and footer values **Company**, **Openings**
(headcount) and optional **Employment type**. Card **Apply for this role**
shows **Apply now** (`ApplyForm`) for a matching candidate session, or **Sign
in to apply** (links to `/login?next=/careers/[tenant]/jobs/[id]`) and
**Candidate area** for anonymous or non-candidate visitors. Malformed tenant or
job-id slugs (outside `[A-Za-z0-9][A-Za-z0-9_-]{0,31}` /
`[A-Za-z0-9][A-Za-z0-9_-]{0,63}`) are redirected **307** to `/login?next=…` by
the proxy; format-valid unknown or non-OPEN vacancies render 404.

**States and messages.** Loading: `src/app/careers/loading.tsx`. Applying:
button shows **Submitting...** and is disabled while the POST is in flight; the
form sends `POST /api/v1/public/[tenant]/vacancies/[id]/apply` with an
idempotency key and default source `CAREER_PORTAL`. Success shows **Application
submitted.** plus **View my applications**. `ApplyForm` maps only four error codes to specific messages: **You already have
an active application for this vacancy.** (`DUPLICATE_APPLICATION`), **This
vacancy is no longer accepting applications.** (`VACANCY_CLOSED`), **Please sign
in as a candidate to apply.** (`UNAUTHORIZED`), and **Too many attempts. Please
try again shortly.** (`RATE_LIMITED`). Every other code — including
`FORBIDDEN_SCOPE` (for example a stale or wrong-tenant candidate session), a
missing idempotency key or a network/non-JSON failure — falls back to the
generic **Could not submit the application. Please try again.**. The message is
rendered inline through `FormAlert` and repeated with `toast.error`; the button
is disabled while pending and the success state replaces it with **Application
submitted.** and **View my applications**. 404 applies to a format-valid
unknown tenant/vacancy or a non-OPEN vacancy; malformed slugs are redirected
307 by the proxy.

## Candidate profile page {#platform-admin-public-careers-profile}

**Route** `/careers/[tenant]/me/profile` · **Access** requires a session;
only a `CANDIDATE` account of that tenant sees the candidate area.

**Access states.** No session: redirects to
`/login?next=%2Fcareers%2F%5Btenant%5D%2Fme%2Fprofile`. Authenticated HRIS
account (for example the Platform Admin): renders **Candidate account
required** — **This area is only available to candidate accounts of this career
portal.** Candidate session for another tenant: renders **Wrong career portal**
— **Your candidate account belongs to a different career portal.** A malformed
tenant slug is redirected **307** to `/login?next=…` by the proxy; a
format-valid unknown or inactive tenant renders 404.

**Fields (candidate of the tenant).** Header **Candidate profile** with
**Browse open jobs** action. Summary card: **Full name**, **Email**, **Phone**
(or **Not provided**). Edit card **Update profile** with **Full name** and
**Phone** fields and **Save** (PATCH `/api/v1/public/[tenant]/me/profile`;
success **Profile updated.**). **My applications** card lists each application
with vacancy title, **Applied {date}** and current stage label; empty state
**You have not applied to any vacancies yet.** If no candidate profile exists
for the account, the summary card shows **Profile not found** — **We could not
find a candidate profile for your account. Submit an application to create
one.**, and the edit card is hidden.

## Public API conventions {#platform-admin-public-careers-conventions}

- **Base path** `/api/v1/public/[tenantCode]`; vacancy reads return only
  `status = OPEN` records. A format-valid `tenantCode` that resolves to an
  unknown or non-`ACTIVE` tenant returns `404 NOT_FOUND`.
- **Proxy routing**: `proxy.ts` treats only exact public patterns as public:
  the tenant segment must match `[A-Za-z0-9][A-Za-z0-9_-]{0,31}` and vacancy or
  offer id segments must match `[A-Za-z0-9][A-Za-z0-9_-]{0,63}`. A path outside
  those patterns (for example `/careers/foo.bar` or
  `/api/v1/public/foo.bar/vacancies`) is not public; without a session cookie it
  redirects **307** to `/login?next=…` (API paths included, not a JSON
  `NOT_FOUND`).
- **Response envelope**: success returns `{ data, nextCursor? }` with an
  `X-Request-Id` header; errors return
  `{ "error": { "code", "message", "requestId", "fields"? } }` with the same
  header.
- **Sessions**: discovery and `candidate/register` need no session. `apply`,
  `me/profile`, `me/applications` and `offers/[offerId]/respond` call
  `requirePortalCandidateSession`: no session → `401 UNAUTHORIZED`, non-candidate
  account → `403 FORBIDDEN_SCOPE`, candidate of another tenant → `403
FORBIDDEN_SCOPE` from `assertPortalTenant`.
- **Mutations** (`register`, `apply`, `PATCH me/profile`, `offers/.../respond`)
  require a same-origin request (cross-origin → 403) and an idempotency key via
  `Idempotency-Key` header or `client_request_id` body field; missing key →
  `422 VALIDATION_FAILED` (`idempotencyKey`/`client_request_id` required), key
  reused with a different payload → `409 IDEMPOTENCY_CONFLICT`.
- **Rate limits**: public reads 120 requests per minute, public mutations 30 per
  minute, keyed by tenant code and route scope; exceeding the limit returns
  `429 RATE_LIMITED`. With the frozen-clock server preload the in-memory limiter
  sees frozen time, so restart the server between long capture sessions.
- **Public vacancy view fields**: `vacancyId`, `title`, `description`,
  `requirements`, `headcount`, `companyName`, `positionTitle`, `orgUnitName`,
  `employmentTypeName`, `publishedAt`. `GET me/applications` returns
  `MyApplicationView[]` with `applicationId`, `vacancyId`, `vacancyTitle`,
  `stageLabel` and `appliedAt`.

## Endpoint reference {#platform-admin-public-careers-endpoints}

::: table {#tbl-pa-public-endpoint-overview caption="Public /api/v1/public endpoint overview"}

| Method and path                                                | Session                                           | Success                    |
| -------------------------------------------------------------- | ------------------------------------------------- | -------------------------- |
| `GET /api/v1/public/[tenantCode]/vacancies`                    | None (public)                                     | `200 { data, nextCursor }` |
| `GET /api/v1/public/[tenantCode]/vacancies/[vacancyId]`        | None (public)                                     | `200 { data }`             |
| `POST /api/v1/public/[tenantCode]/candidate/register`          | None (public); same-origin + idempotency          | `201 { data }`             |
| `POST /api/v1/public/[tenantCode]/vacancies/[vacancyId]/apply` | CANDIDATE, same tenant; same-origin + idempotency | `201 { data }`             |
| `GET /api/v1/public/[tenantCode]/me/profile`                   | CANDIDATE, same tenant                            | `200 { data }`             |
| `PATCH /api/v1/public/[tenantCode]/me/profile`                 | CANDIDATE, same tenant; same-origin + idempotency | `200 { data }`             |
| `GET /api/v1/public/[tenantCode]/me/applications`              | CANDIDATE, same tenant                            | `200 { data, nextCursor }` |
| `POST /api/v1/public/[tenantCode]/offers/[offerId]/respond`    | CANDIDATE, same tenant; same-origin + idempotency | `200 { data }`             |

:::

### List public vacancies {#platform-admin-public-endpoint-vacancies}

`GET /api/v1/public/[tenantCode]/vacancies` · public, rate limit 120/min.
Query: `q` (search title/description, max 100 characters; longer returns
`VALIDATION_FAILED` with `q: too_long`), `cursor` (must be an OPEN vacancy id of
the tenant, else `VALIDATION_FAILED` `cursor: invalid_cursor`), `limit`
(default 20, max 50). Returns `{ data: PublicVacancyView[], nextCursor }`
ordered by published date; errors `404 NOT_FOUND` (unknown or inactive tenant),
`422 VALIDATION_FAILED`, `429 RATE_LIMITED`.

### Get a public vacancy {#platform-admin-public-endpoint-vacancy}

`GET /api/v1/public/[tenantCode]/vacancies/[vacancyId]` · public, rate limit
120/min. Returns `{ data: PublicVacancyView }` for an OPEN vacancy in the
tenant. Errors: `404 NOT_FOUND` (format-valid unknown tenant, unknown vacancy,
or vacancy not OPEN), `429 RATE_LIMITED`. A malformed tenant/vacancy slug is
handled by the proxy as a 307 redirect to `/login?next=…`.

### Register a candidate {#platform-admin-public-endpoint-register}

`POST /api/v1/public/[tenantCode]/candidate/register` · public, same-origin,
idempotency required, rate limit 30/min. Body: `email` (valid address, max 254),
`password` (8–128), `fullName` (1–200), optional `phone` (max 32), optional
`profile` JSON object (max 16 KB, depth 8). Creates an ACTIVE `CANDIDATE`
account/candidate record and returns `201 { data: RegisteredCandidate }` where
`RegisteredCandidate` is `{ candidate: CandidateView, userId, email }`.
Errors: `404 NOT_FOUND` (tenant), `422 VALIDATION_FAILED` (`email:
already_registered` for an existing user/candidate, `invalid_email`,
`too_short`, `too_long`, `profile: too_large`/`too_deep`), `409
IDEMPOTENCY_CONFLICT`, `429 RATE_LIMITED`.

### Apply to a vacancy {#platform-admin-public-endpoint-apply}

`POST /api/v1/public/[tenantCode]/vacancies/[vacancyId]/apply` · CANDIDATE
session in the same tenant, same-origin, idempotency required, rate limit
30/min. Body is optional: `source` (must be in the tenant's configured hiring
sources, default `CAREER_PORTAL`, max 64), `sourceDetail` (max 1000). Creates
an application at the pipeline's first stage and returns
`201 { data: ApplicationView }` (`applicationId`, `vacancyId`, `candidateId`,
`currentStage`, `status`, `source`, `sourceDetail`, `appliedAt`, `updatedAt`).
Errors: `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE` (non-candidate or wrong
tenant), `404 NOT_FOUND` (vacancy/candidate), `409 VACANCY_CLOSED`, `409
DUPLICATE_APPLICATION` (active application already exists), `422
VALIDATION_FAILED` (unknown source or invalid field), `409 IDEMPOTENCY_CONFLICT`,
`429 RATE_LIMITED`.

### Read or update the candidate profile {#platform-admin-public-endpoint-profile}

`GET /api/v1/public/[tenantCode]/me/profile` (rate limit 120/min) returns
`200 { data: CandidateView }` with `candidateId`, `tenantId`, `userId`, `email`,
`fullName`, `phone`, `status`, `profile`, `linkedPersonId`, `createdAt`,
`updatedAt`. `PATCH` (rate limit 30/min, same-origin + idempotency) accepts
optional `fullName` (1–200), `phone` (max 32 or null) and `profile` JSON (≤16 KB
/ depth 8) and returns `200 { data: CandidateView }`. Errors: `401
UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND` when no candidate profile
exists, `422 VALIDATION_FAILED`, `409 IDEMPOTENCY_CONFLICT`, `429 RATE_LIMITED`.

### List my applications {#platform-admin-public-endpoint-applications}

`GET /api/v1/public/[tenantCode]/me/applications` · CANDIDATE session in the
same tenant, rate limit 120/min. Query `cursor` and `limit`; returns
`200 { data: MyApplicationView[], nextCursor }` where each item has
`applicationId`, `vacancyId`, `vacancyTitle`, `stageLabel` and `appliedAt`.
Errors: `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `422 VALIDATION_FAILED`
(cursor/limit), `429 RATE_LIMITED`.

### Respond to an offer {#platform-admin-public-endpoint-offers}

`POST /api/v1/public/[tenantCode]/offers/[offerId]/respond` · CANDIDATE session
in the same tenant, same-origin, idempotency required, rate limit 30/min. Body
must contain exactly one of `response`, `decision` or `status` with value
`ACCEPTED` or `DECLINED`, plus optional `note` (max 1000); none or more than one
returns `422 VALIDATION_FAILED` (`response: required` /
`response: provide_one_response`). Updates a SENT offer owned by the candidate
and returns `200 { data: OfferView }`; a non-SENT offer returns `409
CONFLICT_STATE` (`status: offer_not_pending_response`). Other errors: `401
UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND` (candidate/offer), `409
IDEMPOTENCY_CONFLICT`, `429 RATE_LIMITED`.

## Public error handling summary {#platform-admin-public-careers-errors}

::: table {#tbl-pa-public-errors caption="Common public career portal errors"}

| HTTP | Code                    | Typical cause / remediation                                                                                                                                                             |
| ---- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 401  | `UNAUTHORIZED`          | Candidate session missing on apply/profile/applications/offer respond; sign in as a candidate                                                                                           |
| 403  | `FORBIDDEN_SCOPE`       | HRIS account used on candidate endpoint, or candidate from another tenant; use a matching CANDIDATE session                                                                             |
| 307  | (redirect to login)     | Path outside the public proxy patterns (malformed tenant/vacancy/offer slug such as `foo.bar`); `/login?next=…` instead of 404/NOT_FOUND                                                |
| 404  | `NOT_FOUND`             | Format-valid unknown/inactive tenant code, unknown or non-OPEN vacancy, unknown offer, or missing candidate profile                                                                     |
| 409  | `VACANCY_CLOSED`        | Vacancy is not OPEN; choose an open vacancy                                                                                                                                             |
| 409  | `DUPLICATE_APPLICATION` | Active application already exists for this candidate and vacancy                                                                                                                        |
| 409  | `CONFLICT_STATE`        | Offer is no longer SENT when responding (`offer_not_pending_response`)                                                                                                                  |
| 409  | `IDEMPOTENCY_CONFLICT`  | Same idempotency key reused with a different payload; generate a fresh key                                                                                                              |
| 422  | `VALIDATION_FAILED`     | Invalid body/query (`invalid_email`, `already_registered`, `too_short`, `too_long`, `q: too_long`, `invalid_cursor`, missing idempotency key, `response` required/provide_one_response) |
| 429  | `RATE_LIMITED`          | Public read (120/min) or mutation (30/min) rate limit exceeded; wait and retry                                                                                                          |
| 500  | `INTERNAL_ERROR`        | Unexpected server error; quote the `requestId` / `X-Request-Id` header                                                                                                                  |

:::

## Screenshots and seeded baseline {#platform-admin-public-careers-screenshots}

No committed screenshots are included for the public portal. The seeded demo
baseline contains no published (OPEN) vacancies and no seeded `CANDIDATE`
account, so the public list would only repeat an empty state and the candidate
area cannot be reached without creating a candidate account. The public screens
and endpoints remain fully documented above and in the coverage tables.
