# ResolveNow Service Desk

ResolveNow is being developed incrementally as a MERN application. The current baseline includes employee registration, login, JWT-protected profile access, and a responsive signed-in landing page. Ticket workflows and privileged role operations are not implemented yet.

## Requirements

- Node.js 20.19 or newer
- npm
- MongoDB (local or hosted)

## Run locally

1. Copy `.env.example` to `.env`.
2. Set `JWT_SECRET` to a private random value of at least 32 characters and configure `MONGODB_URI`.
3. Install dependencies with `npm install`.
4. Start the API and React development server with `npm run dev`.
5. Open `http://localhost:5173`. The API listens on `http://localhost:4000`.

Do not commit `.env` or use the example JWT secret outside local setup. Use HTTPS and a deployment-specific secret in hosted environments.

## Verify

- Run backend tests with `npm test`.
- Build the frontend with `npm run build -w frontend`.
- Check API availability at `GET http://localhost:4000/api/health`.

The initial authentication endpoints and response shapes are documented in [docs/API.md](./docs/API.md). Architecture decisions and the feature-to-file map are in [docs/DECISIONS.md](./docs/DECISIONS.md) and [docs/FEATURE-MAP.md](./docs/FEATURE-MAP.md).
Code0-assisted work is tracked separately in [docs/CODE0-ASSISTED-CHANGES.md](./docs/CODE0-ASSISTED-CHANGES.md).
