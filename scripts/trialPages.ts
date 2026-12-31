import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { initialCycle, trialDraft } from '../src/features/trade/trialExamples'
import { copy, type Locale } from '../src/features/trade/globalCopy'
import {
  contributions,
  idea,
  examplePath,
  exampleTitle,
  examples,
  invitations,
  type Example,
} from '../src/features/trade/trialLinks'

const origin = 'https://sales-radar-ai.vercel.app'
const languages = Object.keys(copy) as Locale[]
const escape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// Build each link preview from the same translations that render the interactive example.
// The template supplies the hashed production bundle; no request data is included.
export function trialDocument(html: string, lang: Locale, kind: Example) {
  const title = escape(exampleTitle(lang, kind))
  const summary = escape(invitations[lang][kind])
  const url = origin + examplePath(lang, kind)
  const alternatives = languages
    .map(
      (to) =>
        '<link rel="alternate" hreflang="' +
        to +
        '" href="' +
        origin +
        examplePath(to, kind) +
        '" />',
    )
    .join('\n    ')
  const head = [
    '<title>' + title + ' · TAKO</title>',
    '<meta name="description" content="' + summary + '" />',
    '<link rel="canonical" href="' + url + '" />',
    alternatives,
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="TAKO" />',
    '<meta property="og:url" content="' + url + '" />',
    '<meta property="og:title" content="' + title + ' · TAKO" />',
    '<meta property="og:description" content="' + summary + '" />',
    '<meta property="og:image" content="' + origin + '/tako.png" />',
    '<meta name="twitter:card" content="summary" />',
  ].join('\n    ')
  const page = html
    .replace(/<html lang="[^"]+">/, '<html lang="' + lang + '">')
    .replace(/<meta\s+(?:name="description"|property="og:[^"]+")\s+[^>]*>/g, '')
    .replace(/<title>[^<]*<\/title>/, () => head)
    .replace(
      '<div id="root"></div>',
      () =>
        '<div id="root"><main lang="' +
        lang +
        '" style="max-width:48rem;margin:4rem auto;padding:1rem"><h1 style="font-size:2rem;font-weight:700">' +
        title +
        '</h1><p>' +
        summary +
        '</p><a href="/app/global?lang=' +
        lang +
        '">' +
        escape(copy[lang].explore) +
        '</a></main></div>',
    )
  if (!page.includes('rel="canonical"') || !page.includes('<h1') || !page.includes('type="module"'))
    throw new Error('Unexpected trial page template')
  return page
}

export function trialLibrary() {
  return {
    type: 'illustrative_trials',
    live: false,
    notice:
      'Templates for small tests, not live projects or measured outcomes. Use /api/trade/feed for public listings.',
    items: languages.flatMap((lang) =>
      examples.map((kind) => ({
        lang,
        kind,
        title: exampleTitle(lang, kind),
        url: origin + examplePath(lang, kind),
        description: invitations[lang][kind],
        briefs:
          kind === 'resource'
            ? contributions.map((k) => ({ contribution: k, ...idea(lang, k) }))
            : [trialDraft(kind, lang, initialCycle)!],
      })),
    ),
  }
}

export function buildTrialPages() {
  const html = readFileSync('dist/index.html', 'utf8')
  const sitemap = readFileSync('dist/sitemap.xml', 'utf8')
  writeFileSync('dist/trials.json', JSON.stringify(trialLibrary()))
  const urls = ['<url><loc>' + origin + '/trials.json</loc></url>']
  for (const lang of languages)
    for (const kind of examples) {
      const path = examplePath(lang, kind)
      const dest = 'dist' + path
      mkdirSync(dirname(dest), { recursive: true })
      writeFileSync(dest, trialDocument(html, lang, kind))
      urls.push('<url><loc>' + origin + path + '</loc></url>')
    }
  writeFileSync(
    'dist/sitemap.xml',
    sitemap.replace(
      '</urlset>',
      urls.filter((entry) => !sitemap.includes(entry)).join('\n') + '</urlset>',
    ),
  )
}
