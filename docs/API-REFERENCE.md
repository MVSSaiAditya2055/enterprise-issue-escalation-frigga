# API Reference

All endpoints are prefixed with `/api`. Responses use
`{ "success": boolean, "data": object|null, "error": object|null }`.

## Health

### `GET /health`

No request body or authentication required.

**200**

```json
{ "success": true, "data": { "status": "ok" }, "error": null }
```

## Authentication

### `POST /auth/register`

Creates an employee account. A caller cannot select a role.

```json
{ "name": "Alex Employee", "email": "alex@example.com", "password": "at-least-8-characters" }
```

**201** returns `{ "user": { "id", "name", "email", "role" }, "token": "..." }`.
**400** is returned for invalid input; **409** for an existing email.

### `POST /auth/login`

```json
{ "email": "alex@example.com", "password": "at-least-8-characters" }
```

**200** returns the public user profile and a JWT. **400** indicates invalid input;
**401** indicates incorrect credentials or an inactive account.

### `GET /auth/me`

Requires `Authorization: Bearer <token>`.

**200** returns `{ "user": { "id", "name", "email", "role" } }`.
**401** is returned when the token is missing, invalid, expired, or its account is inactive.

## Administrator user management

The routes below require a valid bearer token for an active `administrator`
account. Missing or invalid authentication returns **401**; other roles receive
**403**. All user responses omit password hashes and bootstrap metadata.

### `GET /admin/users?page=1&limit=25&search=&role=&isActive=`

Lists users. `limit` is 1–100; supported filters are case-insensitive name/email
search, one of the defined roles, and `isActive=true|false`.

**200** returns:

```json
{
  "success": true,
  "data": {
    "users": [{ "id": "...", "name": "...", "email": "...", "role": "employee", "isActive": true }],
    "pagination": { "page": 1, "limit": 25, "total": 1, "pages": 1 }
  },
  "error": null
}
```

Invalid filters return **400**.

### `GET /admin/users/:userId`

Returns `{ "user": { "id", "name", "email", "role", "isActive", "createdAt", "updatedAt" } }`.
Returns **400** for an invalid ID and **404** when no user exists.

### `POST /admin/users`

Creates a support account. Only `support_manager` and `support_agent` may be
created through this endpoint; public registration remains employee-only.

```json
{ "name": "Alex Agent", "email": "alex@example.com", "password": "at-least-8-characters", "role": "support_agent" }
```

Returns **201** with `{ "user": { "id", "name", "email", "role", "isActive", "createdAt", "updatedAt" } }`.
Invalid values return **400**; duplicate email returns **409**.

### `PATCH /admin/users/:userId`

Accepts `role` and/or `isActive`, and rejects all other fields. Promotion to
administrator is allowed only for a currently active account. A request that
combines `role: "administrator"` and `isActive: false` returns **400**.
Existing administrator accounts cannot be demoted or deactivated through the
application; those attempts return **409**. A missing user returns **404**.

```json
{ "role": "support_manager" }
```

Successful updates return **200** with the safe user shape. Account activation
and deactivation take effect immediately for existing tokens because protected
requests reload the active user from MongoDB.

## Initial administrator provisioning

Run `npm run provision-admin -w backend` in an interactive terminal. The
command prompts for name, email, and a hidden password; it does not accept
credentials as arguments or log the password. It refuses to bootstrap when an
administrator already exists. The app API cannot demote/deactivate an
administrator; emergency recovery is an operator procedure against MongoDB.

## Ticket management

All ticket endpoints require `Authorization: Bearer <token>` for an active
account and use the standard response envelope. The server derives ticket
creator, assignment actor, activity actor, and timestamps; clients cannot
directly edit activity history or protected ticket fields. Employee reads are
owner-scoped in MongoDB and return **404** for both a missing ticket and
another employee's ticket. Support agents can view tickets assigned to them
and tickets they created; their status privileges apply only to tickets
currently assigned to them. Managers and administrators can access the full
queue.

Ticket categories are `account_access`, `hardware`, `software`, `network`, and
`other`. Priorities are `low`, `medium`, `high`, and `urgent`. Lifecycle
statuses are `open`, `assigned`, `in_progress`, `pending`, `resolved`, and
`closed`. New tickets always start as `open`.

The public ticket shape includes `id`, `ticketId`, `title`, `description`,
`category`, `priority`, `status`, safe `createdBy` and `assignee` references,
`createdAt`, `updatedAt`, and numeric `version`. Detail and mutation
responses also include `activities`; list responses omit the activity array
to keep queue results bounded. Safe user references contain only `id`, name,
email, and role (the assignee may also include `isActive`).

### `POST /tickets`

Available to all active roles. Allowed body fields are required `title`
(3–160 characters), `description` (1–10,000 characters), `category`, and
`priority`.

```json
{
  "title": "Cannot access account",
  "description": "The account login is failing.",
  "category": "account_access",
  "priority": "high"
}
```

Returns **201** with the ticket object. `ticketId` is generated by the server,
`status` is `open`, `createdBy` is the caller, and `assignee` is `null`. The
initial `ticket_created` activity records the actor and initial content.
Invalid or protected fields return **400**.

### `GET /tickets?page=1&limit=25`

Available to all active roles. `page` must be a positive safe integer and
`limit` must be 1–100; unsafe offsets are rejected with **400**. Employees
receive only their own tickets. Support agents receive their assigned tickets
and their own created tickets. Managers and administrators receive the full
queue.

**200** returns `{ "tickets": [ticket, ...], "pagination": { "page", "limit",
"total", "pages" } }`, sorted by creation time and ID in descending order.
The response omits each ticket's `activities` field.

### `GET /tickets/eligible-assignees?page=1&limit=25`

Only administrators and support managers may access this authenticated,
paginated list. It returns active `support_agent` accounts only, with safe
`id`, `name`, `email`, `role`, and `isActive` fields. `limit` is 1–100.

### `GET /tickets/:ticketId`

Any active role may retrieve a ticket allowed by its role's visibility.
Malformed IDs return **400**; missing and non-owned employee tickets return
**404**. The detail response includes activity history in chronological order.
A legacy ticket with no history returns an empty `activities` array; events
are not fabricated.

### `PATCH /tickets/:ticketId`

Employees may edit their own tickets; support agents may edit tickets assigned
to them or created by them; support managers and administrators may edit any
ticket. Submit one or more content fields and the current `expectedVersion`.
Unknown, empty, missing-version, and protected-field submissions return
**400**. Stale versions return **409**.

```json
{ "title": "Updated title", "expectedVersion": 3 }
```

The response includes the updated ticket, incremented `version`, and a
`content_updated` activity entry when content actually changed.

### `PATCH /tickets/:ticketId/assignee`

Only administrators and support managers may assign or reassign a ticket.
The body accepts only `assigneeId` (a MongoDB user ID) and the current
`expectedVersion`. The assignee must be an active support agent. Resolved
tickets must first be reopened; closed tickets cannot be assigned. An
unassigned open ticket becomes `assigned`. Assigning a legacy unassigned
`in_progress` or `pending` ticket also sets its status to `assigned`; a
reassignment resets an active ticket to `assigned`. The update and associated
activity entries are saved atomically with the version increment.
Invalid/ineligible assignees or lifecycle conflicts return **409**; stale
versions return **409**.

```json
{ "assigneeId": "65f012345678901234567890", "expectedVersion": 3 }
```

### `PATCH /tickets/:ticketId/status`

Only support agents, support managers, and administrators may change status;
employees receive **403**. The body accepts only `status` and
`expectedVersion`. Support agents can change status only when currently
assigned to the ticket. All transitions are checked against persisted state:

| Role | Allowed transitions |
| --- | --- |
| Support agent (assigned ticket only) | `assigned → in_progress`; `in_progress → pending` or `resolved`; `pending → in_progress` or `resolved` |
| Support manager / administrator | `assigned → in_progress`; `in_progress → pending` or `resolved`; `pending → in_progress` or `resolved`; `resolved → in_progress` (reopen) or `closed` |

`closed` is terminal. Invalid or stale transitions return **409**. Each
successful status mutation increments `version` and records a backend-authored
activity event in the same atomic single-document update.

Every ticket mutation requires the caller's current `expectedVersion`.
Missing legacy `__v` values are treated as version 0, and a successful update
initializes/increments the version safely. A mismatch or race returns **409**
with a reload-and-retry message; clients must use the latest version from the
ticket response. MongoDB's single-document compare-and-swap update keeps the
ticket state and activity entries consistent without transactions or a
replica set.

Ticket IDs use a random human-readable identifier backed by a unique MongoDB
index; collisions are retried a bounded number of times. No counter, replica
set, or transaction is required. There is no ticket deletion endpoint.

## Unknown API endpoints

Unknown routes under `/api` return **404** in the standard JSON error shape:

```json
{
  "success": false,
  "data": null,
  "error": { "message": "The requested API endpoint was not found." }
}
```
