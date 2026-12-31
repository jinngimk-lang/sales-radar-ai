import type { Project } from './Projects'
export const modes = ['human', 'agent', 'hybrid'] as const
export function matchingRoles(project: Project, worker: string) {
  if (project.locked || project.declined) return []
  return project.seats.flatMap((seat, slot) =>
    slot > 0 &&
    seat.taken === false &&
    (!worker || worker === 'any' || !seat.mode || seat.mode === worker)
      ? [{ ...seat, slot }]
      : [],
  )
}

export function preferredApplication(p: Project, filter: string) {
  const candidates = matchingRoles(p, filter)
  const first =
    candidates.find((s) => s.mode === filter) ?? candidates[0] ?? matchingRoles(p, '')[0]
  return { slot: first?.slot, mode: first?.mode ?? modes.find((x) => x === filter) ?? 'human' }
}
