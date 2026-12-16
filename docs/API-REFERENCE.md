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

### `GET /ready`

No authentication required. Returns **200** with
`{ "success": true, "data": { "status": "ready" }, "error": null }` after
required startup initialization and while MongoDB remains connected;
otherwise returns **503** with
`{ "success": false, "data": { "status": "not_ready" }, "error": { "message": "The service is not ready." } }`.
This readiness endpoint does not change the existing `/health` liveness
response.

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

Successful and unsuccessful login attempts are audited. Failed attempts use a
generic reason and never store the supplied email/login identifier. Audit
storage is best-effort for authentication and does not change the existing
login response if the audit write fails.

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

## Administrator audit logs

These read-only endpoints require an active administrator bearer token.
Unauthenticated requests return **401** and all other roles receive **403**.
There are no public audit creation, modification, or deletion routes.

### `GET /admin/audit-logs`

Supports bounded server-side pagination and optional filters: `page`, `limit`,
`action`, `resourceType`, `actorId`, `resourceId`, `from`, and `to`.
Pagination defaults to page 1 and 25 records; `limit` is 1–100 and the offset
cannot exceed 10,000. Dates use inclusive UTC calendar dates in `YYYY-MM-DD`
form. Results sort newest-first by `(occurredAt, _id)` for a stable order.
Invalid or unsupported parameters return **400**.

```json
{
  "success": true,
  "data": {
    "auditRecords": [{
      "id": "...",
      "action": "ticket.content_updated",
      "actorType": "authenticated_user",
      "actorId": "...",
      "resourceType": "ticket",
      "resourceId": "RN-0123456789ABCDEFG",
      "occurredAt": "...",
      "outcome": "success",
      "changes": [{ "field": "priority", "previous": "low", "next": "high" }],
      "changedFields": ["priority"],
      "context": {
        "source": "api",
        "reason": null,
        "cycleNumber": null,
        "deadlineAt": null,
        "detectedAt": null,
        "parentResourceType": null,
        "parentResourceId": null
      }
    }],
    "pagination": { "page": 1, "limit": 25, "total": 1, "pages": 1 }
  },
  "error": null
}
```

Supported actions are `auth.login.succeeded`, `auth.login.failed`,
`user.registered`, `admin.user.created`, `admin.user.role_changed`,
`admin.user.activated`, `admin.user.deactivated`,
`admin.bootstrap_provisioned`, `ticket.created`,
`ticket.content_updated`, `ticket.assigned`, `ticket.reassigned`,
`ticket.status_changed`, `ticket.reopened`, `ticket.closed`,
`sla.policy_updated`, `sla.response_breached`, `sla.resolution_breached`,
`sla.escalated`, `comment.public_created`, and
`comment.internal_note_created`. Resource types are `authentication`, `user`,
`ticket`, `sla_policy`, and `comment`.

Audit values are allowlisted. Content-change records may show changed field
names but omit title/description values; comment bodies and internal-note
content are never copied. Passwords, password hashes, tokens, authorization
headers, raw failed-login identifiers, request bodies, and environment secrets
are excluded. System-generated SLA records identify `actorType: "system"` and
include safe deadline/detection metadata.

## Initial administrator provisioning

Run `npm run provision-admin -w backend` in an interactive terminal. The
command prompts for name, email, and a hidden password; it does not accept
credentials as arguments or log the password. It refuses to bootstrap when an
administrator already exists. The app API cannot demote/deactivate an
administrator; emergency recovery is an operator procedure against MongoDB.

## SLA policy management

These endpoints require an active administrator bearer token. Policy durations
are whole elapsed calendar minutes from 1 through 525,600. Default policies are
created idempotently at startup only when a priority is missing; existing
administrator-configured values are preserved.

### `GET /admin/sla-policies`

Returns the four configured existing ticket priorities in priority order:

```json
{
  "success": true,
  "data": {
    "policies": [{
      "id": "...",
      "priority": "high",
      "responseTimeMinutes": 120,
      "resolutionTimeMinutes": 1440,
      "version": 0,
      "createdAt": "...",
      "updatedAt": "..."
    }]
  },
  "error": null
}
```

### `PATCH /admin/sla-policies/:priority`

Accepts only positive whole-minute response/resolution durations and the
current policy `expectedVersion`. The priority must be one of the existing
ticket priorities (`low`, `medium`, `high`, `urgent`); stale versions return
**409** and invalid values return **400**.

```json
{
  "responseTimeMinutes": 120,
  "resolutionTimeMinutes": 1440,
  "expectedVersion": 0
}
```

Returns `{ "policy": { ... } }` with the incremented version. Policy edits
apply to tickets created afterward; existing tickets retain their captured
policy snapshot and deadlines.

## Ticket management

All ticket endpoints require `Authorization: Bearer <token>` for an active
account and use the standard response envelope. The server derives ticket
creator, assignment actor, activity actor, and timestamps; clients cannot
directly edit activity history or protected ticket fields. Employee reads are
owner-scoped in MongoDB and return **404** for both a missing ticket and
another employee's ticket. Support agents can view tickets assigned to them
and tickets they created; their status privileges apply only to tickets
currently assigned to them. Managers and administrators can access the full
queue. Unsupported authenticated roles fail closed and receive **403** rather
than an unrestricted ticket scope.

Ticket categories are `account_access`, `hardware`, `software`, `network`, and
`other`. Priorities are `low`, `medium`, `high`, and `urgent`. Lifecycle
statuses are `open`, `assigned`, `in_progress`, `pending`, `resolved`, and
`closed`. New tickets always start as `open`.

The public ticket shape includes `id`, `ticketId`, `title`, `description`,
`category`, `priority`, `status`, safe `createdBy` and `assignee` references,
`createdAt`, `updatedAt`, and numeric `version`. Detail and mutation
responses also include `activities` and `sla`; list responses omit the activity
array to keep queue results bounded. Legacy tickets without an SLA snapshot
return `sla: null`. Safe user references contain only `id`, name, email, and
role (the assignee may also include `isActive`).

The SLA response contains the captured `policySnapshot`, `responseDeadlineAt`,
`firstResponseAt`, optional response breach (`deadlineAt`, `detectedAt`),
resolution cycles (`cycleNumber`, `startedAt`, `deadlineAt`, `resolvedAt`,
optional breach), and escalation records (`reason`, optional cycle number,
actual deadline, detection time, and escalation time). System-generated SLA
events in `activities` use `actorType: "system"` and a null actor; no user is
fabricated for automated actions.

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
queue. Existing requests without additional parameters retain the default
creation-date/ID descending order and response shape.

Optional query parameters:

| Parameter | Accepted values and behavior |
| --- | --- |
| `search` | Case-insensitive literal substring over public ticket ID, title, and description; at most 100 characters. Regex metacharacters are escaped. |
| `status` | One of `open`, `assigned`, `in_progress`, `pending`, `resolved`, `closed`. |
| `priority` | One of `low`, `medium`, `high`, `urgent`. |
| `category` | One of `account_access`, `hardware`, `software`, `network`, `other`. |
| `assignee` | A MongoDB user ID or `unassigned`; manager/administrator only. Employees and agents receive **403** if they request this filter. |
| `sortBy` | `createdAt` (default), `updatedAt`, or `priority`. |
| `sortOrder` | `asc` or `desc` (default). |

Filters combine. Invalid, repeated/non-string, unknown, or out-of-range values
return **400**. Visibility restrictions are applied before search, filters,
counting, sorting, and pagination. Priority order follows business severity:
ascending is low → medium → high → urgent; descending reverses that order.
Equal sort values use creation time and `_id` as deterministic tie-breakers.

**200** returns `{ "tickets": [ticket, ...], "pagination": { "page", "limit",
"total", "pages" }`; `total` reflects all matching tickets before
pagination. List tickets continue to omit `activities`.

### `GET /tickets/filter-options`

Available to all active roles. It returns the supported `statuses`,
`priorities`, and `categories`. `assignees` is empty for employees and agents.
Managers and administrators receive safe support-agent IDs/names and active
state, including inactive agents only while they are still assigned to a
ticket, plus the `unassigned` option. No email, password, or unrelated user
fields are returned.

### `GET /dashboard`

Available to all active roles. The server derives the role and identity from
the authenticated account and scopes each aggregation to that role's current
ticket visibility. The response includes `role` and role-specific data:

- **Employee:** `tickets` (`total`, `open`, `active`, `pending`, `resolved`,
  `closed`), `byStatus`, `byPriority`, five `recentTickets`, and bounded
  `recentActivity`.
- **Support agent:** `assigned` (`total`, `active`, `pending`, `resolved`,
  `byStatus`, `byPriority`, `sla`, and five recently updated assigned
  tickets), `personallyCreated.total`, and bounded `recentActivity`.
  Assigned and personally-created counts are separate measures and can
  overlap.
- **Support manager:** system-wide `tickets` (`total`, `active`, `pending`,
  `unassignedActive`), `byStatus`, `byPriority`, `byCategory`,
  `workloadByAgent`, `sla`, up to ten `attentionTickets`, and bounded
  `recentActivity`.
- **Administrator:** the manager fields plus `usersByRole`, with active and
  inactive counts for each role; no user PII is included in those counts.

Across all roles, active tickets are `open`, `assigned`, `in_progress`, and
`pending`; `pending` is also reported as a subset. Manager/administrator
`workloadByAgent` reports assigned total, active, pending, and resolved
counts. Inactive agents with remaining assignments are labeled inactive;
missing user references are represented as unavailable rather than exposing
other account data.

The SLA response contains `response` and `resolution` obligation summaries,
each with `completedOnTime`, `completedLate`, `completed`,
`outstandingPending`, `outstandingOverdue`, `approaching`, and
`complianceRate`. Response is one obligation per ticket; resolution is one
obligation per stored cycle, including every reopened cycle. The four
obligation states are mutually exclusive. A completed timestamp at or after
its deadline is late. An uncompleted obligation at or past its deadline is
overdue. Legacy tickets without an SLA snapshot are reported separately in
`sla.tickets.withoutSla` and are not included in the compliance denominator.

`complianceRate` is completed-on-time divided by all completed obligations
(completed-on-time plus completed-late); it is `null` when no obligation is
completed. Pending, overdue, and legacy obligations are never treated as
compliant. An obligation is “approaching” only while outstanding and before
its deadline, within the final 25% of its original policy duration, capped at
24 hours. Response and resolution windows use their respective duration
values from the captured policy snapshot and their stored deadlines.

`sla.tickets.responseBreach`, `resolutionBreach`, and `anyBreach` count
distinct tickets; a ticket with several breached resolution cycles is counted
once. These include outstanding obligations whose deadline has passed even
if the periodic monitor has not yet persisted a breach. `escalated` is the
distinct number of tickets with escalation records; `escalationEvents` counts
the records themselves. `attentionTickets` are active tickets with an
overdue or approaching SLA obligation, or unassigned high/urgent priority.
The activity feed exposes only event metadata from the 50 most recently
updated visible tickets and is capped at ten events; it omits change payloads,
comment bodies, and internal notes.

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

### SLA lifecycle rules

- The first response is the first `assigned → in_progress` transition. The
  response clock starts at ticket creation; if the transition is later than
  its deadline, the response breach and escalation are recorded atomically
  with that transition.
- The resolution clock starts at ticket creation. Pending status and
  reassignment do not pause or reset either clock. A later priority edit does
  not change the original priority snapshot or any existing deadline.
- Reopening a resolved ticket starts a new resolution cycle using the original
  snapshot's resolution duration. The original response deadline, first
  response, response breach, and previous resolution cycles/escalations remain
  unchanged. Each resolution-cycle breach is deduplicated separately.
- A ticket resolved after its deadline records the resolution breach and
  escalation in the same version-checked status update, even before the
  periodic monitor runs. The monitor records any other overdue active
  response/resolution breaches; it stores the actual deadline separately from
  the time detection was recorded.
- SLA timestamps are UTC dates and deadlines use elapsed calendar time.
  Resolution breaches apply to active cycles on open, assigned, in-progress,
  and pending tickets. Closed tickets are terminal and are not monitored.
- Legacy tickets without SLA snapshots continue to work and return no
  synthesized deadlines or breach history. SLA policies do not backfill old
  tickets.

The in-process monitor starts only after MongoDB connection, indexes, and
default policy initialization succeed. Its default interval is 60,000 ms;
`SLA_MONITOR_INTERVAL_MS` accepts integers from 1,000 to 3,600,000 ms.
Overlapping runs in one process are coalesced, failures are logged without
crashing the API, and shutdown stops the timer and waits for active work.
Ticket breach, escalation, activity, and version changes use atomic
single-document conditional updates, compatible with standalone MongoDB.
Escalation records do not alter assignee, status, or priority.

Ticket IDs use a random human-readable identifier backed by a unique MongoDB
index; collisions are retried a bounded number of times. No counter, replica
set, or transaction is required. There is no ticket deletion endpoint.

## Ticket comments

Comments are stored in a separate collection. Every response includes only
the public comment fields (`id`, `ticketId`, safe `author` reference, `content`,
`visibility`, and server-generated `createdAt`); author, timestamp, and
notification intents cannot be supplied by the caller. Content is trimmed and
must contain 1–5,000 characters. Editing and deletion are not supported.

Employees can list and create only public comments on tickets they own.
Support agents can list and comment on tickets assigned to them or created by
them; support managers and administrators can access the full ticket queue.
Internal notes can be listed or created only by authorized support staff.
Employee comment-list responses contain public comments only, and internal
note content is never copied into ticket activities or notification messages.
Closed tickets remain readable but reject new comments with **409**.

### `GET /tickets/:ticketId/comments?page=1&limit=25`

Requires authentication and current access to the related ticket. `page` must
be a positive safe integer and `limit` must be 1–100. Results are ordered
oldest-first by `(createdAt, _id)` and include pagination metadata.

### `POST /tickets/:ticketId/comments`

Requires authentication and current access to a non-closed ticket. Only
`content` and `visibility` are accepted; visibility is `public` or `internal`.
Employees attempting an internal note receive **403**. Malformed, empty,
overlong, or protected-field requests receive **400**; inaccessible tickets
return **404**.

```json
{ "content": "The service is available again.", "visibility": "public" }
```

Returns **201** with `{ "comment": { ... } }`. The author and timestamp are
derived from the authenticated request and server clock.

## In-app notifications

All notification endpoints require an active authenticated user. Returned
notifications contain only `id`, `type`, a safe human-readable `message`,
`ticketId`, `createdAt`, nullable `readAt`, and `isRead`. Internal-note text,
ticket description, credentials, source intent data, and other users'
notifications are never returned.

### Notification recipient matrix

Recipients are deduplicated and the actor is excluded from their own
assignment, status, and comment notifications. Recipient eligibility and
ticket visibility are checked again at dispatch and when notifications are
read:

| Event | Eligible recipients |
| --- | --- |
| Assignment / reassignment | Ticket creator and new assignee; the assigning actor is excluded. Former assignees are not notified. |
| Status change / reopen / close | Ticket creator and current assignee; the acting user is excluded. |
| Public comment | Ticket creator and current assignee; comment author is excluded. |
| Internal note | Active support agents, managers, and administrators who currently have ticket access; note author is excluded. Employee recipients are always excluded. |
| SLA breach and escalation | Ticket creator, current assignee, and active support managers/administrators with current ticket access. A single `sla_escalated` event represents the breach and escalation together. |

### `GET /notifications?page=1&limit=25`

Lists only the caller's notifications that remain visible under their current
role and ticket access, newest-first by `(createdAt, _id)`. Pagination bounds
match the comment endpoint. If reassignment or a role change removes ticket
access, prior notifications for that ticket no longer appear.

### `GET /notifications/unread-count`

Returns `{ "unreadCount": 0 }` for the caller's currently visible unread
notifications. It applies the same current-access and internal-note filtering
as the list endpoint.

### `PATCH /notifications/:notificationId/read`

Marks one currently visible notification as read. The operation is idempotent
and returns `{ "notification": { ... } }`. Invalid IDs return **400**;
another user's, missing, or no-longer-visible notifications return **404**.

### `PATCH /notifications/read-all`

Marks all currently visible unread notifications for the caller as read and
returns `{ "modifiedCount": 0 }` (or the number changed). Repeating the request
is safe and returns zero when nothing changes.

## Notification persistence and retry behavior

Ticket event notification intents are appended to their ticket activity in
the same version-checked single-document mutation. A comment and its intent
are inserted together in the comments collection. The dispatcher re-reads
the source ticket/comment and active recipient users, then revalidates current
ticket access before delivery. A unique `(recipient, eventKey)` index and
upsert make retries idempotent; SLA event keys distinguish response breaches
from each individual resolution cycle. Successfully handled intents are
removed from their source document, while a failed delivery leaves the intent
available for a later scan. Partial delivery is safe because existing
recipient/event rows are reused on retry.

Ticket/comment persistence and notification persistence span separate MongoDB
documents, so standalone MongoDB cannot provide a cross-document transaction.
The primary ticket or comment operation remains successful if notification
delivery fails; the pending intent is retried by the process-local dispatcher.
This intentionally avoids a misleading API error after the primary write has
committed. There is no external delivery provider, distributed lease, or
dead-letter queue. Permanent storage failures remain pending and are logged
for retry; notification records have no automatic expiry policy.

## Audit persistence and operational behavior

Ticket audit intents are embedded in the same version-checked ticket update
that commits ticket content, assignment, lifecycle, or SLA system events.
Comment intents are inserted with their comment. User and SLA-policy audit
intents are included in their conditional source-document updates. The
dispatcher writes immutable audit records with unique event keys and removes
only the matching completed intent; a duplicate record insert is treated as
already complete only after confirming that event key exists. Concurrent
updates append distinct intents, and cleanup matches the exact event key.

Source changes and their embedded intents are atomic single-document writes.
Audit records are separate MongoDB documents, so standalone MongoDB cannot
atomically commit both the primary mutation and its audit record. On audit
storage failure, a successful primary API mutation remains successful and
its durable intent is retried by the process-local dispatcher. Authentication
has no source-document mutation, so its audit write is explicitly best-effort;
login results are never changed by an audit failure. Audit readers can
therefore see delayed events during storage or process outages. There is no
transaction, distributed dispatcher lock, dead-letter queue, or automatic
audit retention.

On startup, required configuration is validated before connecting; MongoDB,
required indexes, and default SLA policies must initialize before the HTTP
server listens. Startup/index failures set a non-zero process exit status
after bounded cleanup. Structured operational logs contain event names and
allowlisted metadata, not request payloads or credentials. SIGINT/SIGTERM
stop new readiness, drain HTTP requests and workers, and close MongoDB within
a bounded deadline. Background workers do not overlap within one process and
recover on later scans after logged failures. Multiple application processes
may scan the same source intents; unique event keys and conditional cleanup
make duplicate dispatch safe, but scheduling remains process-local.

## Unknown API endpoints

Unknown routes under `/api` return **404** in the standard JSON error shape:

```json
{
  "success": false,
  "data": null,
  "error": { "message": "The requested API endpoint was not found." }
}
```
