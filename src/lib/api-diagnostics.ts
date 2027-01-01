// Allowlisted labels only. Never accept a URL, error object, request body,
// headers, user identifiers, tokens, or student/staff data in diagnostics.
import { randomUUID } from 'node:crypto'

const surfaces = ['mobile-workspace', 'mobile-admin', 'mobile-attendance-export', 'web-overview'] as const
type Surface = typeof surfaces[number]

export function createApiDiagnostics(surface: Surface, now = () => performance.now(), emit = (line: string) => console.error(line)) {
  if (!surfaces.includes(surface)) throw new Error('Unknown diagnostics surface.')
  const requestId = randomUUID()
  const started = now()
  const headers = {
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Request-ID': requestId,
  }
  function failure(status: number) {
    if (!Number.isInteger(status) || status < 500 || status > 599) return
    const elapsed = Math.round(now() - started)
    const durationMs = Number.isFinite(elapsed) ? Math.max(0, Math.min(elapsed, 3600000)) : 0
    // Fixed shape means error messages, stack traces, input and secrets cannot
    // be included accidentally. Platform server logs remain organization-side.
    emit(JSON.stringify({ event: 'api_failure', surface, status, requestId, durationMs }))
  }
  return { requestId, headers, failure }
}
