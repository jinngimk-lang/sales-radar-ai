import type { Brief } from './brief'
import { Composer } from './Gallery'
import { modes, partnerShare, type Terms } from './worldProject'
import { starter } from './Projects'
import './trade.css'
import './tako.css'
import './studio.css'
import './journey.css'

export default function BriefEditor({
  brief,
  terms,
  close,
  done,
}: {
  brief: Brief
  terms: Terms
  close: () => void
  done: (id?: string) => void
}) {
  const project = starter(brief.kind)
  project.milestone = brief.trial
  if (brief.role === 'broker') {
    project.seats[0].job = '队长 · 渠道方'
    project.seats[1].job = '产品与交付'
  }
  const percent = partnerShare(terms.share)
  if (percent !== null) {
    project.seats[0].share = 100 - percent
    project.seats[1].share = percent
  }
  if (terms.partner.trim()) project.seats[1].job = terms.partner.trim()
  project.seats[1].mode = modes.find((m) => m === terms.mode)
  project.basis = terms.basis
  return (
    <div className="trade" lang="zh">
      <Composer
        initialKind={brief.kind}
        initialProduct={brief.title}
        initialByline={terms.byline}
        role={brief.role}
        initial={-1}
        sketch={{
          cue: '',
          product: brief.title,
          title: brief.title,
          note: brief.trial,
          description: brief.need,
          resource: brief.offer,
          role: brief.role,
          project,
        }}
        close={close}
        done={(privateInvite, id) => done(privateInvite ? undefined : id)}
      />
    </div>
  )
}
