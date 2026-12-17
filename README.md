
# ResolveNow — Enterprise Service Desk & Issue Escalation System

**Report. Assign. Track. Resolve.**

ResolveNow is a full-stack MERN application designed to simplify internal IT support and enterprise issue management. It provides a centralized platform where employees can report issues, support teams can manage and resolve tickets, and administrators can oversee service performance, access control, and operational accountability.

Built as part of the **Frigga Cloud Software Developer Intern Assessment**, the application was developed incrementally across eight phases, with documented engineering decisions, AI-assisted development, automated testing, and independent verification.

---

## Features & Functionality

- **Authentication & Security** — Employee registration, JWT-based authentication, password hashing, protected APIs, and role-based access control.
- **Ticket Management** — Create, edit, assign, reassign, and track support tickets throughout their lifecycle.
- **SLA Monitoring & Escalation** — Configurable response and resolution deadlines with automated breach detection and escalation tracking.
- **Team Collaboration** — Public ticket comments, restricted internal notes, and persistent in-app notifications.
- **Role-Specific Dashboards** — Personalized ticket statistics, workload distribution, priority breakdowns, and SLA performance analytics.
- **Search & Filtering** — Server-side keyword search, status and priority filters, sorting, and pagination.
- **User Administration** — Support account provisioning, role management, and account activation/deactivation.
- **Audit Logging** — Administrator-accessible records of authentication, ticket operations, account changes, and SLA events.
- **Operational Reliability** — Centralized error handling, input validation, retryable background processing, health checks, and graceful shutdown.

## User Roles

| Role | Responsibilities |
| :--- | :--- |
| Employee | Report issues, manage personal tickets, track progress, and communicate with support staff. |
| Support Agent | Manage assigned and personally created tickets, update assigned ticket statuses, and collaborate through comments and internal notes. |
| Support Manager | Oversee the ticket queue, assign and reassign tickets, monitor workloads, and review SLA performance. |
| Administrator | Manage users, configure SLA policies, oversee ticket operations, and inspect audit records. |

### Ticket Lifecycle

```text
Open → Assigned → In Progress → Resolved → Closed
                       ↕           │
                    Pending ───────┘
                       ↑
             Authorized reopening
             returns to In Progress
```

Tickets follow controlled, role-based status transitions. Closed tickets cannot be reopened.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| Frontend | React.js, Vite, React Router, CSS3 |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose ODM |
| Authentication | JSON Web Tokens (JWT), bcryptjs |
| Testing | Node.js Test Runner, Supertest |
| Development | VS Code, Git, GitHub, npm Workspaces |
| AI Assistance | CodeZero VS Code Extension, GitHub Copilot Chat |

---

## Application Architecture

ResolveNow follows a modular full-stack architecture, separating presentation, API handling, business logic, and database operations.

```text
┌──────────────────────────────────────┐
│           React Frontend             │
│          localhost:5173              │
│                                      │
│  Dashboards · Tickets · Admin Pages  │
│  Auth Context · API Client           │
└──────────────────┬───────────────────┘
                   │
                   │ REST API / JSON
                   │ JWT Bearer Authentication
                   ▼
┌──────────────────────────────────────┐
│           Express.js Backend         │
│          localhost:4000              │
│                                      │
│  Routes → Middleware → Controllers   │
│                  ↓                   │
│               Services               │
│                  ↓                   │
│          Mongoose Models             │
│                                      │
│  SLA Monitor · Notification Worker   │
│  Audit Dispatcher                    │
└──────────────────┬───────────────────┘
                   │
                   │ Mongoose ODM
                   ▼
┌──────────────────────────────────────┐
│               MongoDB                │
│                                      │
│  Users · Tickets · SLA Policies      │
│  Comments · Notifications · Audits   │
└──────────────────────────────────────┘
```

### Design Highlights

- Backend-enforced authorization rather than relying solely on frontend restrictions.
- Centralized validation and consistent JSON error responses.
- Version-based concurrency checks to prevent stale ticket updates.
- SLA policy snapshots that preserve original ticket deadlines.
- Retryable notification and audit processing with duplicate prevention.
- Sensitive information excluded from audit records.

---

## Project Structure

```text
ResolveNow/
├── backend/
│   ├── src/
│   │   ├── config/          # Environment and database configuration
│   │   ├── controllers/     # API request handling
│   │   ├── middleware/      # Authentication, authorization and errors
│   │   ├── models/          # MongoDB schemas
│   │   ├── routes/          # REST API endpoints
│   │   ├── services/        # Business logic and background processing
│   │   ├── utils/           # Shared backend utilities
│   │   ├── app.js           # Express application
│   │   └── server.js        # Server startup and shutdown
│   ├── test/                # Backend automated tests
│   └── package.json
│
├── frontend/
│   ├── src/
│   │   ├── api/             # API communication
│   │   ├── context/         # Authentication state
│   │   ├── pages/           # Application screens
│   │   └── utils/           # Shared frontend utilities
│   ├── test/                # Frontend automated tests
│   └── package.json
│
├── docs/                    # Technical and development documentation
├── screenshots/             # Application and development evidence
├── .code0/                  # CodeZero task records
├── .env.example             # Environment configuration template
├── .gitignore
├── package.json             # Root workspace scripts
└── README.md
```

---

## Setup & Installation

### Prerequisites

- Node.js **20.19 or newer**
- npm
- MongoDB — local installation or hosted instance
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/MVSSaiAditya2055/enterprise-issue-escalation-frigga.git
cd enterprise-issue-escalation-frigga
```

### 2. Install Dependencies

```bash
npm install
```

The project uses npm workspaces to manage frontend and backend dependencies from the root directory.

### 3. Configure Environment Variables

Copy the provided environment template.

**Windows (Command Prompt):**

```cmd
copy .env.example .env
```

**Linux / macOS:**

```bash
cp .env.example .env
```

Configure the following values in `.env`:

| Variable | Description |
| :--- | :--- |
| `PORT` | Backend port, default `4000` |
| `MONGODB_URI` | Development MongoDB connection URI |
| `MONGODB_TEST_URI` | Separate MongoDB database for automated testing |
| `JWT_SECRET` | Private random secret of at least 32 characters |
| `JWT_EXPIRES_IN` | JWT expiration duration |
| `CLIENT_URL` | Frontend origin |
| `VITE_API_URL` | Backend API base URL |

For a local MongoDB installation, the database configuration can use:

```env
MONGODB_URI=mongodb://127.0.0.1:27017/resolvenow
MONGODB_TEST_URI=mongodb://127.0.0.1:27017/resolvenow_test
```

Keep the test database separate from the development database.

**Never commit `.env`, database credentials, or private JWT secrets to version control.**

---

## Running the Application

### Start the Frontend & Backend

Ensure MongoDB is running, then execute:

```bash
npm run dev
```

| Service | Address |
| :--- | :--- |
| React Application | http://localhost:5173 |
| Express Backend | http://localhost:4000 |
| API Health | http://localhost:4000/api/health |
| API Readiness | http://localhost:4000/api/ready |

### Initial Administrator Setup

Open a separate interactive terminal in the project directory:

```bash
npm run provision-admin -w backend
```

Follow the interactive prompts to create the initial administrator. Password input is hidden.

Employees can register through the application. Support agent and support manager accounts are provisioned by an administrator.

Existing administrator accounts cannot be demoted or deactivated through the application, preventing accidental administrator lockout.

### Example Application Workflow

1. Register and log in as an employee.
2. Create a support ticket with a category, description, and priority.
3. Assign the ticket to an active support agent using a manager or administrator account.
4. Log in as the assigned agent and update the ticket status.
5. Exchange comments and monitor SLA deadlines.
6. Resolve and close the ticket through the authorized workflow.
7. Review dashboard statistics and administrative audit records.

---

## Testing & Verification

### Backend Tests

```bash
npm test
```

### Frontend Tests

```bash
npm test -w frontend
```

### Production Build

```bash
npm run build -w frontend
```

### Final Verification Results

| Verification | Result |
| :--- | :--- |
| Backend automated tests | 77 / 77 passed |
| Frontend automated tests | 28 / 28 passed |
| Total automated tests | **105 / 105 passed** |
| Failed tests | 0 |
| Skipped tests | 0 |
| Frontend production build | Successful |
| Manual browser verification | Completed |

Automated testing covers authentication, authorization, input validation, ticket lifecycle management, assignment, SLA monitoring, notifications, dashboard aggregation, audit logging, and operational reliability.

Manual browser verification was performed across all four application roles. The final development phase was independently verified after AI-assisted implementation.

For detailed test results and verification history, see [Testing & Verification](docs/TESTING.md).

---

## Screenshots & Demonstration

### 1. Employee Dashboard

Personalized ticket statistics, status distribution, priority breakdown, and notification access.

![Employee Dashboard](screenshots/employee-dashboard.png)

### 2. Ticket Management

A sample enterprise VPN connectivity issue demonstrating ticket details, priority, category, editing, and lifecycle status.

![Ticket Management](screenshots/ticket-details.png)

### 3. Running the MERN Application

Concurrent frontend and backend development servers with successful MongoDB connectivity.

![Application Running](screenshots/application-running.png)

### 4. Automated Backend Testing

Independent execution of the backend test suite, with all 77 tests passing.

![Backend Test Results](screenshots/test-results.png)

### 5. CodeZero-Assisted Development

CodeZero development session showing implementation verification, documentation updates, and technical limitations identified during Phase 6.

![CodeZero Development Session](screenshots/codezero-session.png)

---

## AI Development Experience

### CodeZero VS Code Extension

The [CodeZero VS Code Extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) was used during the first six development phases to assist with application analysis, implementation planning, API development, debugging, refactoring, and automated testing.

The development process followed an incremental workflow:

```text
Requirement Analysis
        ↓
Implementation Planning
        ↓
Developer Review & Approval
        ↓
CodeZero-Assisted Implementation
        ↓
Independent Testing & Debugging
        ↓
Documentation & Git Commit
```

AI-generated changes were reviewed and independently verified before being incorporated into the application.

### Specific Development Activities Using CodeZero

#### Task 1 — Authentication & API Error Handling

**How CodeZero helped:**  
Reviewed the existing authentication flow and API error handling, identified inconsistent error responses and potential stale-session handling problems, and assisted with implementing corrective changes.

**Independent verification:**  
Executed backend and frontend tests, checked the production build, and reviewed the authentication and API-client behavior.

**Final outcome:**  
Consistent JSON API errors, safer frontend error messages, and improved session restoration that preserves authentication during temporary network failures.

#### Task 2 — Role-Based Access Control & User Administration

**How CodeZero helped:**  
Assisted with designing and implementing backend role restrictions, administrator user management, support account provisioning, and validation of account operations.

**Independent verification:**  
Ran 31 backend tests and 7 frontend tests, verified the production build, and manually tested administrator workflows and unauthorized access restrictions.

**Final outcome:**  
Four application roles with backend-enforced permissions, protected administrator accounts, and controlled support account management.

#### Task 3 — Ticket Assignment & Activity History

**How CodeZero helped:**  
Assisted with ticket assignment and reassignment, controlled status transitions, backend-generated activity history, and version-based concurrency checks.

**Independent verification:**  
Executed 37 backend tests and 16 frontend tests, verified the production build, and completed 28 manual browser checklist checks.

**Final outcome:**  
A controlled ticket lifecycle with role-specific access, assignment tracking, persistent activity history, and stale-update protection.

#### Task 4 — SLA Monitoring & Automated Escalation

**How CodeZero helped:**  
Assisted with implementing configurable SLA policies, ticket-level policy snapshots, deadline calculations, background breach monitoring, and escalation tracking.

**Independent verification:**  
Executed 49 backend tests and 20 frontend tests. Manually verified response and resolution breaches, policy changes, reopening behavior, and deadline preservation.

**Final outcome:**  
Automated SLA monitoring with configurable response and resolution targets, persistent breach records, and escalation tracking.

#### Task 5 — Ticket Comments & Notifications

**How CodeZero helped:**  
Assisted with implementing public comments, restricted internal notes, persistent notifications, recipient authorization, and retryable notification processing.

**Independent verification:**  
Executed 59 backend tests and 23 frontend tests, verified the production build, and completed seven manual browser verification scenarios.

**Final outcome:**  
Role-aware collaboration and persistent notifications with duplicate prevention and retry handling.

### Additional AI Assistance

After the CodeZero usage limit was reached, GitHub Copilot Chat was used for the final two development phases:

- Role-specific dashboards, search, filtering, and analytics.
- Audit logging and operational reliability.

These activities are documented separately and are not represented as CodeZero-assisted work.

The complete development records distinguish AI-assisted implementation, tool-run verification, independent developer testing, and known limitations.

- [CodeZero Activity Log](docs/CODEZERO-ACTIVITY-LOG.md)
- [GitHub Copilot Activity Log](docs/COPILOT-ACTIVITY-LOG.md)

---

## Engineering Documentation

Detailed technical documentation is maintained separately to keep this README focused on application functionality and evaluation.

| Document | Description |
| :--- | :--- |
| [API Reference](docs/API-REFERENCE.md) | API endpoints, request/response formats, validation, and permissions |
| [Feature Map](docs/FEATURE-MAP.md) | Implemented features and application workflows |
| [Architecture Decisions](docs/DECISIONS.md) | Engineering decisions, design rationale, and trade-offs |
| [Development Log](docs/DEVELOPMENT-LOG.md) | Incremental development history across eight phases |
| [Testing & Verification](docs/TESTING.md) | Automated tests, manual verification, and testing limitations |
| [CodeZero Activity Log](docs/CODEZERO-ACTIVITY-LOG.md) | CodeZero-assisted development activities |
| [Copilot Activity Log](docs/COPILOT-ACTIVITY-LOG.md) | Additional AI-assisted development records |

---

## Known Limitations

- Notifications are currently delivered within the application; external email and SMS delivery are not implemented.
- Ticket deletion is intentionally unsupported.
- SLA deadlines use elapsed calendar time rather than business-hour calendars.
- Background dispatchers are process-local and are not designed for distributed worker coordination.
- Standalone MongoDB does not provide cross-document transactions. Notification and audit delivery may therefore be delayed during persistence failures.
- Authentication audit persistence is best-effort.
- Frontend automated tests cover utilities and API-client behavior; mounted React component integration tests are not currently included.
- The application is configured for local execution and has not been publicly deployed.

Additional implementation-specific limitations and engineering trade-offs are documented in the supporting technical documents.

---

## Developer

**Maddikonda Veera Sesha Sai Aditya**

B.Tech — KL University

Developed for the **Frigga Cloud Software Developer Intern Assessment**.

[GitHub Repository](https://github.com/MVSSaiAditya2055/enterprise-issue-escalation-frigga)

---

**ResolveNow — Bringing structure, visibility, and accountability to enterprise support.**
