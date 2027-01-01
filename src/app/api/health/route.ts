import { connection } from 'next/server'

// Public liveness only. Never return database state, credentials, user counts,
// build metadata, or school/student data. Authenticated readiness is tested separately.
export async function GET() {
  await connection()
  return Response.json({ status: 'ok' }, {
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  })
}
