# Local verification

Run `npm test` with Node.js 24 in the repository root. All 29 automated tests passed during packaging. The API suite uses a separate temporary folder and a private ephemeral port. It does not access a live database.

- 18 engine tests exercise placement, exact fits, malformed sizes, duplicate names, lifecycle, rejected moves, neutral migration and restart costs, host failures, stranded recovery, replay, heatmap reconstruction, group scaling, consolidation and what-if isolation.
- 11 HTTP and configuration tests exercise storage health, production guardrails, session checks, evaluator reset, a competing write at the same revision, persistence, tenant filtering and all required REST paths.
- The application built successfully with Vite. Chromium checks exercised the file-based standalone demo and the full app with a temporary MongoDB 7.0.24 instance, private runtime credentials and production mode enabled. Both completed VM creation, stop, start, restart, movement, failover, restoration, replay, invoice download, changing placement, auto-scaling, termination, adding a tenant, demo reset and mobile navigation. The MongoDB run also checked sign-out on reload and persistence after a new login. A separate test restarted the API and recovered a saved 24-vCPU, 32-GB VM, its event and its INR 88/hour billing rate from MongoDB.
- The browser dashboard was inspected at desktop and mobile sizes. The live chart represents the capacities of running VMs in a simulation, rather than operating-system performance counters.

No remote provider deployment, third-party assessment cases, external uptime test or load test was performed. For a deployed acceptance check, open the health URL, sign in, save a new VM and confirm it after signing in from another browser.
