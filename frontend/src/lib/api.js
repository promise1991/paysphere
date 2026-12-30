const BASE = import.meta.env.VITE_API_URL || '/api'

export class ApiError extends Error {
  constructor(message, code, status) { super(message); this.code = code; this.status = status }
}

export async function api(path, { method = 'GET', body, headers = {} } = {}) {
  const token = localStorage.getItem('token')
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 20000)
  let res, data
  try {
    res = await fetch(BASE + path, {
      method, signal: ctrl.signal,
      headers: {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
        ...headers
      },
      body: body && JSON.stringify(body)
    })
    data = await res.json()
  } catch {
    throw new ApiError('We couldn’t get a response from the server. Check your connection and try again.', 'NETWORK', res?.status)
  } finally { clearTimeout(timer) }
  if (!res.ok) {
    if (res.status === 401 && token) { localStorage.removeItem('token'); window.location.assign('/login') }
    throw new ApiError(data?.error?.message || 'Request failed', data?.error?.code, res.status)
  }
  return data
}

export const naira = (kobo = 0) =>
  new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(kobo / 100)

// String maths only, so no floating point value ever reaches the API
export function toKobo(input) {
  const m = String(input).replace(/,/g, '').trim().match(/^(\d+)(?:\.(\d{0,2}))?$/)
  if (!m) return null
  const kobo = Number(m[1] + (m[2] || '').padEnd(2, '0'))
  return Number.isSafeInteger(kobo) && kobo > 0 ? kobo : null
}
