import { NextResponse, type NextRequest } from 'next/server';
import { getSession } from '@/server/session';
import { listRecords, createRecord } from '@/server/masters';
import { getEntity } from '@/lib/pure/entities.ts';
import { parseListQuery } from '@/lib/pure/list-query.ts';
import type { RawInput } from '@/lib/pure/validate.ts';
import { apiError } from '../respond';

/**
 * GET  /api/v1/{entity}?q=&page=&size=&sort=&f.<medan>=   → senarai berhalaman
 * POST /api/v1/{entity}  (JSON)                              → cipta
 * Pengesahan melalui sesi cookie Supabase (sama seperti aplikasi web).
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ entity: string }> }) {
  const def = getEntity((await params).entity);
  if (!def) return apiError({ code: 'NOT_FOUND', status: 404, message: 'Entiti tidak wujud' });
  const s = await getSession();
  if (!s) return apiError({ code: 'UNAUTHENTICATED', status: 401, message: 'Sila log masuk' });
  if (!s.perms.has(`${def.permission}.view`)) return apiError({ code: 'FORBIDDEN', status: 403, message: 'Tiada kebenaran' });
  const q = parseListQuery(def, Object.fromEntries(req.nextUrl.searchParams));
  try {
    const { rows, total } = await listRecords(def, q);
    return NextResponse.json({ data: rows, meta: { total, page: q.page, pageSize: q.pageSize } });
  } catch (e) {
    const d = (e as { domain?: Parameters<typeof apiError>[0] }).domain;
    return apiError(d ?? { code: 'INTERNAL', status: 500, message: 'Ralat dalaman' });
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ entity: string }> }) {
  const def = getEntity((await params).entity);
  if (!def) return apiError({ code: 'NOT_FOUND', status: 404, message: 'Entiti tidak wujud' });
  let body: unknown;
  try { body = await req.json(); } catch { return apiError({ code: 'VALIDATION', status: 400, message: 'JSON tidak sah' }); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return apiError({ code: 'VALIDATION', status: 400, message: 'Badan permintaan mesti objek JSON' });
  const res = await createRecord(def.key, body as RawInput);
  if (!res.ok) return apiError(res.error, res.fieldErrors);
  return NextResponse.json({ data: { id: res.id } }, { status: 201 });
}
