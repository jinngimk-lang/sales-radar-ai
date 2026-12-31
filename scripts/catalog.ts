import { buildTrialPages } from './trialPages'
import { writeFileSync } from 'node:fs'
import { editorials, cardSlug } from '../src/features/trade/editorials'
writeFileSync(
  'dist/examples.json',
  JSON.stringify({
    type: 'Editorial examples, not live offers. For public posts use /api/trade/feed.',
    items: editorials.map((x) => ({
      note: x.note,
      title: x.title,
      tag: x.tag,
      product: x.product,
      category: x.category,
      path: '/app/home?card=' + encodeURIComponent(cardSlug(x)),
      source: x.pair?.a.url,
      summary: x.pair?.a.summary,
    })),
  }),
)

buildTrialPages()
