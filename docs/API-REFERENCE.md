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

## Unknown API endpoints

Unknown routes under `/api` return **404** in the standard JSON error shape:

```json
{
  "success": false,
  "data": null,
  "error": { "message": "The requested API endpoint was not found." }
}
```
