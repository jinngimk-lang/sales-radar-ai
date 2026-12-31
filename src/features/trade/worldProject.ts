import { type Brief, fields, type Draft } from './brief'
import type { Locale } from './globalCopy'
import type { Project } from './Projects'
import type { Listing } from './publishing'
import { shareCopy } from './worldText'

import { modes } from './openRoles'
export { modes, matchingRoles } from './openRoles'
export const openings = ['any', ...modes] as const
export const blankTerms = { mode: '', byline: '', partner: '', share: '', basis: '' }
export type Terms = typeof blankTerms

export function partnerShare(raw: string) {
  const s = raw.normalize('NFKC').trim()
  return /^\d{1,3}$/.test(s) && Number(s) <= 100 ? Number(s) : null
}

export function composeProject(brief: Brief, fields: Terms, lang: Locale) {
  const { byline, partner, basis } = fields
  const share = partnerShare(fields.share)
  const mode = modes.find((m) => m === fields.mode)
  if (
    share === null ||
    (!!fields.mode && !mode) ||
    ![byline, partner, basis].every((x) => x.trim() && !x.includes('\0')) ||
    byline.length > 40 ||
    partner.length > 28 ||
    basis.length > 220
  )
    return null
  const project: Project = {
    kind: brief.kind,
    version: 1,
    basis: basis.trim(),
    milestone: brief.trial,
    seats: [
      { job: shareCopy[lang][brief.role], share: 100 - share },
      { job: partner.trim(), share, ...(mode ? { mode } : {}) },
    ],
  }
  // Build the public payload from reviewed fields only. The agent prompt and feed URL stay local.
  return {
    title: brief.title,
    product: brief.title,
    role: brief.role,
    resource: brief.offer,
    description: brief.need,
    byline: byline.trim(),
    project,
  } satisfies Partial<Listing>
}
export type Offer = NonNullable<ReturnType<typeof composeProject>>

export function safeCard(value: string | null) {
  return value && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value) ? value : ''
}

export function globalCard(lang: Locale, id: string) {
  return '/app/global?' + new URLSearchParams({ lang, card: id })
}

export type SavedBrief = { as: Brief['role']; input: Draft; terms: Terms; savedAt: number }
export function restoreBrief(raw: unknown): SavedBrief | undefined {
  if (!raw || typeof raw !== 'object') return
  const { as, input, terms, savedAt } = raw as SavedBrief
  if (!Number.isSafeInteger(savedAt) || savedAt <= 0 || !['buyer', 'broker', 'seller'].includes(as))
    return
  const valid = <T extends Record<string, string>>(value: T, limits: Record<keyof T, number>) =>
    value &&
    Object.keys(limits).every((k) => typeof value[k] === 'string' && value[k].length <= limits[k])
  if (
    !valid(input, fields) ||
    !valid(terms, { mode: 6, share: 3, byline: 40, partner: 28, basis: 220 })
  )
    return
  const { title, offer, need, trial } = input
  const { share, byline, partner, basis, mode } = terms
  if (mode && !modes.some((x) => x === mode)) return
  return {
    as,
    input: { title, offer, need, trial },
    terms: { share, byline, partner, basis, mode },
    savedAt,
  }
}
