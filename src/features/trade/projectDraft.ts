import type { Sketch, Project } from './Projects'
import { read, write } from './client'

const key = 'project-text-v1'
export type LocalProject = Sketch & { byline: string; topic: string; savedAt: number }
type TextProject = Omit<LocalProject, 'cue' | 'savedAt'>
const validText = (value: unknown, limit: number): value is string =>
  typeof value === 'string' && value.length <= limit

// Keep only the editable public text and team proposal. Never serialize a listing or a form.
export function projectText(input: TextProject, savedAt: number): LocalProject {
  const { product, title, note, description, role, resource, project, byline, topic } = input
  return {
    cue: '',
    product,
    title,
    note,
    description,
    role,
    resource,
    byline,
    topic,
    savedAt,
    project: {
      kind: project.kind,
      basis: project.basis,
      milestone: project.milestone,
      version: 1,
      seats: project.seats.map(({ job, share, mode, task }) => ({ job, share, mode, task })),
    },
  }
}

function validTeam(team: Project) {
  return (
    team &&
    (team.kind === 'wish' || team.kind === 'team') &&
    validText(team.basis, 220) &&
    validText(team.milestone, 300) &&
    Array.isArray(team.seats) &&
    team.seats.length >= 2 &&
    team.seats.length <= 8 &&
    team.seats.every(
      (s) =>
        s &&
        validText(s.job, 28) &&
        (s.task === undefined || validText(s.task, 120)) &&
        (s.mode === undefined || ['human', 'hybrid', 'agent'].includes(s.mode)) &&
        Number.isInteger(s.share) &&
        s.share >= 0 &&
        s.share <= 100,
    )
  )
}

export function parseProject(value: unknown) {
  if (!value || typeof value !== 'object') return
  const draft = value as LocalProject
  if (
    !Number.isSafeInteger(draft.savedAt) ||
    draft.savedAt <= 0 ||
    !['seller', 'broker', 'buyer'].includes(draft.role) ||
    !validText(draft.product, 70) ||
    !validText(draft.title, 64) ||
    !validText(draft.note, 1200) ||
    !validText(draft.description, 1200) ||
    !validText(draft.resource, 400) ||
    !validText(draft.topic, 40) ||
    !validText(draft.byline, 40) ||
    !validTeam(draft.project)
  )
    return
  return projectText(draft, draft.savedAt)
}

export function readProject() {
  return parseProject(read(key, null))
}
export function saveProject(input: TextProject, previous?: number) {
  const existing = readProject()
  if (
    existing &&
    existing.savedAt !== previous &&
    !window.confirm('本机已有一份项目草稿，确定要替换吗？')
  )
    return false
  const next = projectText(input, Date.now())
  if (!parseProject(next) || !write(key, next)) {
    window.alert('保存失败，请检查分成比例、字数和浏览器存储空间。本次编辑仍保留在页面中。')
    return false
  }
  return true
}
export function forgetProject(savedAt: number) {
  return readProject()?.savedAt === savedAt && write(key, null)
}
