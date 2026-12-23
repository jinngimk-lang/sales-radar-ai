// Require product tokens in the visible evidence. A provider hit alone is insufficient.
export function relevant(text, term) {
  const words = (s) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []
  const normalize = (s) => s.replace(/ies$/, 'y').replace(/(?<!s)s$/, '')
  const tokens = new Set(words(text).map(normalize))
  const query = words(term)
  if (
    /^bearings?$/i.test(term) &&
    /\b(?:load|weight|interest)[- ]bearing\b|bearing (?:structure|protector|puller|extractor|housing|grease|seal)s?\b/i.test(
      text,
    )
  )
    return false
  if (
    /^water pumps?$/i.test(term) &&
    (!/\bwater(?:[\s-]+[a-z]+){0,2}[\s-]+pumps?\b/i.test(text) || /pump pliers?/i.test(text))
  )
    return false
  return (
    query.length > 0 &&
    query.every((t) => (/[\u3400-\u9fff]/u.test(t) ? text.includes(t) : tokens.has(normalize(t))))
  )
}
