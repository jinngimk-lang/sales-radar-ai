export async function api<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch('/api/trade/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: signal || AbortSignal.timeout(24000),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || '服务暂不可用')
  return data
}
export function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem('sr:' + key) || 'null') ?? fallback
  } catch {
    return fallback
  }
}
export function write(key: string, data: unknown) {
  try {
    localStorage.setItem('sr:' + key, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}
