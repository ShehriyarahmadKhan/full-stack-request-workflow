# Request Workflow — Full-Stack Assignment

A small full-stack web app that manages requests through a controlled
status workflow, with backend-enforced role permissions.

**Workflow:** `Draft → Submitted → Approved / Rejected / Cancelled`

**Stack:** Next.js 16 (App Router) · TypeScript · API Routes · Zod ·
Tailwind CSS · Vitest · in-memory storage (no database, no extra
infrastructure — it runs locally with `npm install && npm run dev`).

## Demo users

There is no real login in this assignment build. The acting user is
picked in the UI (and remembered in `localStorage`) and sent to the API
as `x-user-id` / `x-user-role` headers. The backend looks the id up in
`lib/users.ts` and rejects the request if the role does not match the
stored user — so a client cannot claim to be a Reviewer just by
changing a header.

| id | Name | Role |
| --- | --- | --- |
| `creator-1` | Alice Rahman | Creator |
| `creator-2` | Sara Khan | Creator |
| `reviewer-1` | Daniel Ahmed | Reviewer |

Two Creators exist on purpose: it lets you verify ownership rules
(Alice cannot submit Sara's draft).

## Quick start

```bash
npm install
npm run dev        # http://localhost:3000
```

Other scripts:

```bash
npm test           # Vitest — workflow unit tests (lib/workflow.test.ts)
npm run typecheck  # tsc --noEmit
npm run lint       # ESLint
npm run build      # production build
npm start          # run the production build
```

Requires Node.js 20+ (developed on Node 24).

## What you can do in the UI

- **As a Creator** (Alice or Sara): create a draft request (title ≥ 3
  chars, description ≥ 10 chars), submit your own drafts, cancel your
  own Draft / Submitted requests.
- **As a Reviewer** (Daniel): approve or reject Submitted requests
  (rejection needs a reason, shown to the creator).
- Filter by status, see per-status counts, and expand any request to
  see its full status history (who moved it, when, and why).
- Buttons only preview what the backend allows for the signed-in
  user. Try the forbidden paths — e.g. as a Reviewer, try to approve a
  Draft, or as Alice, submit Sara's draft — and watch the API answer
  `400` / `403` with a structured error.

The app seeds 4 requests on first load (one Draft, one Submitted, one
Approved, one Rejected) so every state is visible immediately.

## API

All routes return `{ data: … }` on success and
`{ error: { code, message, details? } }` on failure. Every route
except `GET /api/users` requires the `x-user-id` / `x-user-role`
headers (missing/invalid → `401 UNAUTHORIZED`).

### `GET /api/requests`

List requests. Optional filters: `?status=Submitted&createdBy=creator-1`
(an invalid `status` → `400`).

### `POST /api/requests` — Creator only

```json
{ "title": "New laptop for the design team", "description": "One 16-inch laptop…" }
```

Creates a request with `status: "Draft"` and `createdBy` taken from
the authenticated user (a client-supplied `createdBy` is ignored).
Invalid/missing fields → `400 VALIDATION_ERROR` with per-field
details. Reviewers → `403 FORBIDDEN`. Success → `201`.

### `GET /api/requests/[id]`

One request, including its history. Unknown id → `404 NOT_FOUND`.

### `PATCH /api/requests/[id]`

Move a request to a new status:

```json
{ "status": "Approved" }
```

```json
{ "status": "Rejected", "rejectionReason": "Budget already allocated." }
```

- An illegal state move (e.g. `Draft → Approved`, or anything out of
  `Approved`) → `400 INVALID_TRANSITION`.
- A move the role may not perform, or a Creator touching someone
  else's request → `403 FORBIDDEN`.
- Rejecting without a reason (≥ 3 chars) → `400 VALIDATION_ERROR`.
- Success → `200` with the updated request, including the new history entry.

### `GET /api/users`

The demo users (no secrets).

### Try it with curl

```bash
# Create a draft as Alice
curl -X POST http://localhost:3000/api/requests \
  -H 'x-user-id: creator-1' -H 'x-user-role: Creator' \
  -H 'Content-Type: application/json' \
  -d '{"title":"Standing desk","description":"Adjustable desk for the lab"}'

# Submit it (replace <id>), then approve it as Daniel
curl -X PATCH http://localhost:3000/api/requests/<id> \
  -H 'x-user-id: creator-1' -H 'x-user-role: Creator' \
  -H 'Content-Type: application/json' -d '{"status":"Submitted"}'

curl -X PATCH http://localhost:3000/api/requests/<id> \
  -H 'x-user-id: reviewer-1' -H 'x-user-role: Reviewer' \
  -H 'Content-Type: application/json' -d '{"status":"Approved"}'
```

## Project structure

```
app/
  page.tsx                  UI: role switcher, create form, list, actions, history
  layout.tsx
  api/
    requests/route.ts       GET list · POST create
    requests/[id]/route.ts  GET one · PATCH transition
    users/route.ts          GET demo users
lib/
  types.ts                  Role, RequestStatus, User, RequestItem
  users.ts                  Demo users
  workflow.ts               ★ Centralised transition validation (single source of truth)
  validation.ts             Zod schemas (create / transition / list query)
  auth.ts                   Header-based demo auth (getCurrentUser)
  errors.ts                 ApiError + structured error responses
  store.ts                  In-memory store + seed data
  service.ts                Business logic: create / transition (calls workflow.ts)
  workflow.test.ts          Vitest tests for every transition rule
```

## Design decisions

- **One workflow module.** `lib/workflow.ts` (`canTransition`,
  `allowedNextStatuses`) is the single source of truth. The API
  enforces it in `lib/service.ts`; the UI imports the same function
  only to decide which buttons to render. A transition can never be
  allowed in the UI and blocked by the API (or vice versa) because
  there is only one rule table.
- **Separation of concerns.** Routes do HTTP only (headers, JSON,
  status codes). `lib/service.ts` does business logic. `lib/store.ts`
  does persistence. Swapping the in-memory `Map` for a database means
  changing `lib/store.ts` only — the routes and rules do not change.
- **Zod at the boundary, workflow in the service.** Zod validates the
  *shape* of a payload (required fields, lengths, valid status enum,
  rejection reason required when rejecting). Whether that status is
  *reachable* from the current state for this role is a state error,
  checked separately by the workflow module — so the two failure
  kinds get different codes (`VALIDATION_ERROR` vs
  `INVALID_TRANSITION` / `FORBIDDEN`).
- **Ownership, not just role.** Submit/cancel are Creator-only *and*
  owner-only: a Creator cannot submit or cancel another Creator's
  request. Reviewers may approve/reject any Submitted request.
- **Audit history.** Every request carries a `history` array
  (`from → to`, by whom, in which role, when, with the rejection
  reason as a note), so a status is never just a value — it is
  traceable. The UI shows it per request.
- **Structured errors, proper codes.** `201` create, `200` read /
  transition, `400` validation / invalid transition, `401` missing
  auth headers, `403` wrong role or non-owner, `404` unknown id,
  `500` unexpected. Every error body is
  `{ error: { code, message, details? } }`.
- **In-memory storage.** Allowed by the PRD and the right call for a
  small assignment: zero infrastructure, runs anywhere. The trade-off
  is explicit — data resets on server restart / redeploy, and it does
  not scale across serverless instances. The store is isolated behind
  four functions (`listRequests`, `getRequest`, `insertRequest`,
  `saveRequest`) so a database adapter is a drop-in replacement.

## Assumptions

1. **Cancel means "before a final decision".** The PRD says a Creator
   can cancel "before approval" and that a request "can move to
   Cancelled only if not Approved". Cancel is therefore allowed only
   from `Draft` and `Submitted`. `Rejected` is a finished decision
   like `Approved`, so it is terminal too — cancelling a rejected
   request would erase the reviewer's decision.
2. **No real authentication.** Demo users + headers stand in for a
   session/JWT (see "Demo users"). The backend still enforces roles
   and ownership on every write; the UI never grants a permission.
3. **Only Creators create.** The PRD gives creation to Creators and
   approval/rejection to Reviewers; Reviewers are read + review only.
4. **Rejection needs a reason.** Not stated in the PRD, but a
   rejection without a reason leaves the creator with nothing to fix;
   the API requires ≥ 3 characters and stores it on the request.
5. **No edit / delete.** The PRD defines create, submit, approve,
   reject, cancel and retrieval only. A Draft is edited by cancelling
   it and creating a new one.
6. **In-memory data is demo data.** Seeded requests reset on restart;
   anything created in a live demo is ephemeral.

## Verified

`npm run typecheck`, `npm run lint`, `npm test` (11 workflow tests),
`npm run build`, and a live smoke test of the production build all
pass: 401 without headers, 403 for a Reviewer creating and for a
non-owner submitting, 400 for invalid fields / `Draft → Approved` /
reject-without-reason / cancelling an Approved request, and the full
happy path Draft → Submitted → Approved returning the updated request
with its history.
