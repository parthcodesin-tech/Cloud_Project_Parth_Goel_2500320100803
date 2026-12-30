// NimbusLab, problem 1, p. 1. The same parameters apply to all roll numbers.
const count = 4
const physicalCores = 16
const overcommit = 1.5
const ram = 32
export const variant = {
  label: 'NimbusLab · Problem 1',
  roll_no: '2500320100803',
  problem: 1,
  overcommit,
  rates: { cpu: 3, ram: 0.5 },
  defaultAlgorithm: 'Best fit',
  policies: ['Best fit', 'First fit'],
  images: ['Ubuntu', 'Debian', 'Windows', 'Fedora', 'Alpine'],
  hosts: Array.from({ length: count }, (_, index) => ({
    id: String(index + 1).padStart(2, '0'),
    physicalCores,
    cpu: Math.floor(physicalCores * overcommit),
    ram,
  })),
  // Illustrative energy assumption for the optional consolidation simulator.
  idleWatts: 120,
}
