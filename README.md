# RackPilot

## 1. Project overview

| Field | Value |
|---|---|
| Project | RackPilot |
| Student | Parth Goel |
| University roll | 2500320100803 |
| Course | Fundamental Cloud Computing (25VA302) |
| Problem | 1 · NimbusLab, a mini IaaS console |
| Summary | Simulate VM placement, migration, recovery and usage billing across a shared campus cloud. |

![RackPilot running locally with MongoDB](docs/dashboard.png)

## 2. System parameters

The [single configuration file](backend/services/variant.js) follows the shared values on page 1 of the supplied 2026 NimbusLab brief. The roll number identifies the build. The sheet assigns everyone the same capacity and prices.

| Parameter | Value |
|---|---|
| Physical pool | 4 hosts, each with 16 physical cores and 32 GB RAM |
| Virtual capacity | 1.5× CPU overcommit gives 24 vCPU per host. No RAM overcommit |
| Pool totals | 64 physical cores, 96 vCPU, 128 GB of RAM |
| Placement | Best fit by default. An administrator can switch to First fit in Settings |
| Images | Ubuntu, Fedora, Debian, Windows and Alpine |
| Simulated running price | ₹3 per vCPU-hour plus ₹0.50 per GB-hour of RAM |

Each request must fit on one online host. Best fit minimises the sum of the remaining CPU and RAM fractions, with host order breaking ties. First fit chooses the first feasible host. Stopping retains the host ID and frees both resources. Starting first tries that host, then uses the active policy. If all hosts are full, the VM remains stopped and the error describes the shortage. Only admins can live-migrate a running VM. The event log retains terminated VM charges. [Rules and examples](docs/profile.md)

The three bonus features are host consolidation with a power-off estimate, group auto-scaling from simulated CPU readings and an hourly host heatmap. The optimiser also supports capacity forecasts. Activity log replays historical states. See [testing](docs/testing.md).

## 3. Technical architecture

![Proposed architecture](docs/Architecture_Diagram.png)

The target deployment uses public cloud services. The simulated IaaS console offers virtual compute to campus groups on a shared pool. Real hypervisors, OS images and cloud VMs are not provisioned. The table describes the intended deployment. The supplied build was verified locally.

| Layer | Planned service | Model and reason |
|---|---|---|
| Frontend | React + Vite on Vercel Hobby | PaaS. Vercel builds and hosts the web client without a student-managed server. |
| Backend | Node.js + Express on Render Free | PaaS. Render runs the API and supplies the port and deployment identifier. |
| Persistent data | MongoDB Atlas Free | Managed database, a PaaS service. Stores machines, hosts, active policy, revisions, tenants and events. |
| Storage | Atlas documents | No separate object store is needed. Images are catalogue entries and the browser generates invoices. |
| Source | GitHub | SaaS. Hosts the public repository and its commit history. |

The deployed API authenticates each request, enforces tenant scope, then uses revision-checked MongoDB writes. Important application state is never written to deployed server disk. Only local development has a JSON fallback. [Data model](docs/database-schema.md)

## 4. Proof of zero cost

No card was entered, paid plan started or cloud resource purchased while creating or testing this package. The local runs used Node.js, a temporary MongoDB instance and Chromium. GitHub Free, Vercel Hobby, Render Free and MongoDB Atlas Free are the planned tiers. No external account or billing state has been verified. Before any assessment, document the actual services used and confirm their free status. If asked for payment details, stop and use another approved free option.

## 5. Scaling to 800 users

A shared campus IP can hit the in-process login limiter first. After login, a burst of writes to one cluster can trigger revision conflicts. Reading a full event history per client also increases bandwidth. One free API instance can saturate CPU while checking passwords.

Measure login latency, API latency, conflicts and database throughput under realistic load. Use a shared account-aware throttle, serve static assets through a CDN and add stateless API workers within an approved budget. Partition separate clusters, reserve resources atomically, paginate events and cache read-only aggregates. Adding workers alone cannot remove contention on one shared document. The teaching version limits one workspace to 4,000 events. An 800-user load test has not been conducted.

## 6. Setup and API

Install Node.js 24 with npm. Open the folder containing this README and package.json in VS Code, then run in PowerShell.

~~~powershell
npm.cmd ci
npm.cmd test
npm.cmd run demo
~~~

Open [the console](http://127.0.0.1:4000). Click **Sign in** and use the temporary password printed beside **evaluator** in your local terminal. This signs in to the server-backed sample workspace. Local passwords are regenerated on startup unless set in a private .env. The initial **Local demo** is a separate browser playground. Refresh signs out, then you can log back in to see saved changes. The health check works at [localhost /health](http://127.0.0.1:4000/health). Stop with Ctrl+C.

| Account | Access |
|---|---|
| operator | Admin for the main cluster, initially empty |
| cse, ai, robotics | CSE Department, AI Lab and Robotics Club respectively, in the main cluster |
| evaluator | Admin of an independent, resettable workspace with sample data |

Open Settings to change placement or reset the evaluator fixture. In Physical servers, inspect each host and scroll to the heatmap. In Cloud optimiser, consolidate the cluster or submit CPU readings above the threshold to add a VM. The [deployment guide](docs/deployment.md) explains the cloud settings. Use `npm run api` and `npm run dev` in separate terminals for development. Use `npm run offline` to build an independent HTML demo.

| Variable names in .env.example | Purpose |
|---|---|
| NODE_ENV, PORT | Production mode and platform-assigned HTTP port |
| MONGODB_URI, JWT_SECRET | Private database connection and token signing secret |
| OPERATOR_PASSWORD, EVALUATOR_PASSWORD | Private admin credentials |
| CSE_PASSWORD, AI_PASSWORD, ROBOTICS_PASSWORD | Private tenant credentials. Configure these on Render to enable tenant logins. |
| FRONTEND_URL | Exact frontend origin allowed by the API |
| VITE_API_URL | Public API origin, set during the Vercel build |

Render supplies `RENDER_GIT_COMMIT`. The API reads the first seven characters, falling back to local Git HEAD. A directory without a commit reports `uncommitted`. Never put credentials into Git or Vite settings.

| Method | Route | Use |
|---|---|---|
| GET | `/health` | Public roll_no, problem, commit, service, storage and status |
| POST | `/api/login` | Exchange username and password for a bearer token |
| GET | `/api/state` | Read role-filtered workspace, user, time and revision |
| GET | `/api/hosts` | Admin dashboard with physical, virtual, used and free resources |
| POST | `/api/vms` | Create a VM with name, tenant, cpu, ram and os using active placement |
| PATCH | `/api/vms/{id}` | start, stop, restart, migrate or terminate a VM |
| GET | `/api/tenants/{id}/bill` | Event-derived items and INR total for one authorised tenant |
| POST | `/api/actions` | Policy, tenant, scaling, power, recovery, consolidation and evaluator reset |

[API examples and status codes](docs/API.md) · [Cloud setup](docs/deployment.md)

## 7. Important links

| Item | Current status |
|---|---|
| Live demo | Pending authorised deployment. Local preview at http://127.0.0.1:4000 |
| Backend health | Public URL pending. Local check at http://127.0.0.1:4000/health |
| Public repository | Pending publication by the student |
| Demo video | Captioned local MP4 included with the ZIP. Hosted video URL pending |

Replace these entries only with real, tested URLs. Check that the deployed commit matches GitHub.

## 8. Declaration

OpenAI ChatGPT (Codex) generated the implementation, tests, documentation and local demo materials. [Full AI disclosure](AI_Declaration.md). No individual authorship or in-window completion declaration has been made for the student. The announcement specifies a 20 December 2026 deadline. This revision was prepared after that date. Check eligibility with the faculty and accurately describe any personal contributions.
