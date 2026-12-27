import { db } from '@/lib/db';
export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    await db.ready();
    return Response.json({ ok: true, app: db.app });
  } catch (e) {
    return Response.json({ ok: false, error: /** @type {Error} */ (e).message }, { status: 500 });
  }
}
