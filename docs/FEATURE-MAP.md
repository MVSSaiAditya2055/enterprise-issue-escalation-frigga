# Feature-to-File Map

| Feature | Files | Phase |
| --- | --- | --- |
| API bootstrap and MongoDB connection | `backend/src/server.js`, `backend/src/app.js`, `backend/src/config/database.js` | 1 - implemented |
| Public employee registration and login | `backend/src/controllers/authController.js`, `backend/src/routes/authRoutes.js`, `backend/src/models/User.js`, `backend/src/utils/validation.js` | 1 - implemented |
| JWT and active-account authorization | `backend/src/middleware/auth.js`, `backend/src/middleware/errorHandler.js` | 1 - implemented |
| React registration, login, and protected landing page | `frontend/src/App.jsx`, `frontend/src/context/AuthContext.jsx`, `frontend/src/components/AuthForm.jsx`, `frontend/src/pages/` | 1 - implemented |
| API contract and architecture decisions | `docs/API.md`, `docs/DECISIONS.md` | 1 - implemented |
| Code0 activity provenance | `docs/CODE0-ASSISTED-CHANGES.md` | 1 - initialized; no Code0 changes yet |
| Ticket creation, lifecycle, history, and comments | Not created | Planned |
| Department assignment, workload, and escalation | Not created | Planned |
| SLA scheduling and notifications | Not created | Planned |
| Role-specific dashboards, search, and analytics | Not created | Planned |
| Administration and audit trail | Not created | Planned |
