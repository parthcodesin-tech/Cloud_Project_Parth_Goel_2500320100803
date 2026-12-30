# RackPilot REST reference

Use `http://127.0.0.1:4000` for local testing. Send JSON. Except for GET /health and POST /api/login, all requests use `Authorization: Bearer <token>`. A session lasts four hours. Local passwords are printed in the terminal during startup. Production credentials come from environment settings only.

### Public endpoints

- `GET /health` checks storage. Fields include `roll_no` as a string, `problem` as the number 1, `commit` from the service revision, `status`, `service` and `storage`. HTTP 503 indicates a failed storage check. A server that never started cannot answer.
- `POST /api/login` accepts `username` and `password`. Returns `token`. Rate limit is 15 login attempts per minute per source IP per instance.

### Reads

- `GET /api/state` returns server time, role and authorized state, including the revision, tenants, active machines, hosts and filtered events.
- `GET /api/hosts` is admin-only. Each host contains id, physicalCores, cpu (virtual capacity), ram, online, poweredOff, used, free, load and assigned machines. Offline hosts do not accept requests regardless of unused capacity.
- `GET /api/tenants/{id}/bill` uses the URL-encoded tenant name as ID. Example `GET /api/tenants/CSE%20Department/bill`. The response includes the tenant, timestamp, currency, items with hours and price, and total. Another tenant receives 403.

### VM writes

`POST /api/vms` returns 201 with vm, revision, state, user and now. Example body follows.

~~~json
{"name":"test-api","tenant":"CSE Department","cpu":2,"ram":4,"os":"Ubuntu"}
~~~

Images include Ubuntu, Fedora, Debian, Alpine and Windows. Aliases vcpu, ramGB and image are also accepted. CPU and RAM are positive whole numbers. A tenant may omit its own name. Neither tenants nor operators can bypass active placement by supplying a target on creation.

`PATCH /api/vms/vm-1` updates an existing VM. Use a single JSON body.

| Operation | Body |
|---|---|
| Stop | `{"action":"stop"}` |
| Start | `{"action":"start"}` |
| Running reboot | `{"action":"restart"}` |
| Admin live migration | `{"action":"migrate","host":"04"}` |
| Termination | `{"action":"terminate"}` |

Stopping releases CPU and RAM. Use start to resume a stopped machine. Restart models an instantaneous reboot of a running VM. A stopped or terminated VM cannot be live-migrated. A terminated VM remains on the bill. VM writes optionally take a top-level revision for conflict detection.

### Workspace commands

`POST /api/actions` requires the current revision and a command. For example, use `{"revision":0,"command":{"type":"policy","policy":"First fit"}}` only when the workspace revision is 0.

| Type | Additional command fields |
|---|---|
| policy | policy = Best fit or First fit |
| tenant | name of a new billing group |
| fail, restore | host as a string, such as 04. Restore also powers on a consolidated host. |
| optimise | None. Move feasible workloads and power off idle hosts. |
| scale | id of a running template, threshold and readings keyed by every group member ID |
| reset | None. Evaluator only. Replaces its workspace with the sample. |

The compatibility command types create, start, stop, restart, move and terminate use the same engine and authorization checks as the VM endpoints. Pass id for an existing VM and host for move. Other workspace operations require administrator access. Only the evaluator can reset.

### Errors

The JSON error field includes a readable reason. Status codes include 400 invalid input or transition, 401 invalid session, 403 forbidden, 404 absent record, 409 capacity or revision conflict, 413 oversized body and 429 login rate limit. Refresh current state before reconsidering a stale edit.
