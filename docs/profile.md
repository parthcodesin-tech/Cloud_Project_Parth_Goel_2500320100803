# NimbusLab rules and edge cases

The supplied problem sheet assigns the same values to every student. All required values are in [variant.js](../backend/services/variant.js). The announcement referred to a last-two-digit variant, but the detailed NimbusLab table explicitly specifies common parameters. If the faculty supplies a different version, verify its values first.

## Placement and recovery

Only running VMs consume resources. A 24-vCPU, 32-GB machine fits on an empty host. A 25-vCPU machine cannot, regardless of the other hosts. No disk dimension is used. For each eligible host, Best fit evaluates (free CPU after placement / virtual CPU capacity) + (free RAM after placement / RAM capacity). Smaller is better. First fit scans by ascending host ID.

Stop a VM, fill its previous host, then start the VM. The system moves it automatically if another host fits. Both the reassignment and start appear in the log. An unsuccessful start leaves it stopped. A terminated record is removed from the active list and remains visible in Billing and Activity log.

## Billing example

A VM with 2 vCPU and 4 GB RAM costs 2 × ₹3 + 4 × ₹0.50 = ₹8 per hour. Run for 90 minutes, stop for 150 minutes and run for another 30 minutes. The charge is ₹16. Migration does not add a second interval. The metering algorithm uses timestamps in milliseconds and rounds the total only for display.

## Bonus scenarios

1. Reset the evaluator workspace. Cloud optimiser can move api-gateway off RP-04 and power off the host. Assuming 120 W of idle draw, this saves an estimated 0.12 × 24 = 2.88 kWh per day while it remains off. This is a teaching assumption separate from VM prices. The greedy plan keeps at least one host ready. Use Physical servers to power a host on again.
2. In Auto-scaling group choose a running template. The group includes machines of the same tenant, image, vCPU and RAM. Enter simulated CPU readings for each and submit. An average strictly greater than the threshold adds one VM of that template if it fits. Equality does nothing. Each submission represents one sampling interval.
3. In Physical servers, switch the 12-hour heatmap from CPU to RAM. Each hourly cell reconstructs the running allocations from events. The chart shows a percentage of installed capacity, not the simulated CPU readings used for scaling.

The optional natural-language AI sizing feature is outside this build. No external AI key or paid model is required.
