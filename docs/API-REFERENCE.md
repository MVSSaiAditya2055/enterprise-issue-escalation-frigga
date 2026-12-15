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

## Unknown API endpoints

Unknown routes under `/api` return **404** in the standard JSON error shape:

```json
{
  "success": false,
  "data": null,
  "error": { "message": "The requested API endpoint was not found." }
}
```
