# State and metering

Cloud mode requires MongoDB. Database rackpilot contains collection nimbuslab_workspaces with two documents keyed by _id. The main document is shared by operator and configured tenant accounts. The evaluation document is an isolated, resettable sample cluster. This version uses a separate collection to preserve earlier experimental profiles. Changing the code does not retroactively alter saved prices.

| Field | Purpose |
|---|---|
| revision | Integer incremented on every successful command |
| profile, policy | System configuration and selected placement policy |
| hosts | Host ID, physical cores, virtual CPU, RAM, online and poweredOff state |
| tenants | Tenant identifiers, using names as keys |
| vms | Current running and stopped records with host ID, size, tenant, OS and hourly price |
| events | Ordered timestamped changes with VM snapshots or host changes when applicable |
| started | Start time in Unix milliseconds. The evaluator fixture includes a synthetic history of 25 hours. |

The server reads state, checks permission and validates a transition. The database replaces a document only if the previous revision matches. A conflict returns 409 and the earlier writer keeps its changes. Local development uses an equivalent single-process file store when no MongoDB URI is supplied. Browser demo data is separate. Production cannot start without a database connection.

A stopped VM holds its preferred host ID but uses zero CPU and zero RAM. A failure relocates running VMs where possible. Others stop pending recovery and accrue no charges. Restoring a host resumes pending machines if capacity permits. An ordinary stopped VM stays stopped. Automatic and manual moves are recorded. Termination releases capacity and preserves usage in the log.

The billing function processes snapshots by VM ID. At each event it charges the elapsed milliseconds only when the previous state was Running. Open intervals are closed at the requested billing time. A move updates the host at the same instant, preserving continuous running time. The time machine applies event prefixes without changing the persisted workspace.
