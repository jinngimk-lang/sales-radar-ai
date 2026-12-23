// Require product tokens in the visible evidence. A provider hit alone is insufficient.
export function relevant(text, term) {
  const words = (s) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []
  const normalize = (s) => s.replace(/ies$/, 'y').replace(/(?<!s)s$/, '')
  const tokens = new Set(words(text).map(normalize))
  const query = words(term)
  if (
    /^bearings?$/i.test(term) &&
    /\b(?:load|weight|interest)[- ]bearing\b|bearing structure/i.test(text)
  )
    return false
  return (
    query.length > 0 &&
    query.every((t) => (/[\u3400-\u9fff]/u.test(t) ? text.includes(t) : tokens.has(normalize(t))))
  )
}
