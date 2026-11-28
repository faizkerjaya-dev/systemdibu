import { NextResponse, type NextRequest } from 'next/server';
import { getSession } from '@/server/session';
import { getRecord, updateRecord, setDeleted } from '@/server/masters';
import { getEntity } from '@/lib/pure/entities.ts';
import type { RawInput } from '@/lib/pure/validate.ts';
import { apiError } from '../../respond';

type Ctx = { params: Promise<{ entity: string; id: string }> };
const UUID = /^[0-9a-f-]{36}$/i;

/** GET butiran · PATCH kemas kini (header X-Audit-Reason pilihan) · DELETE soft delete (X-Audit-Reason wajib) */
export async function GET(_req: NextRequest, { params }: Ctx) {
  const { entity, id } = await params;
  const def = getEntity(entity);
  if (!def || !UUID.test(id)) return apiError({ code: 'NOT_FOUND', status: 404, message: 'Tidak dijumpai' });
  const s = await getSession();
  if (!s) return apiError({ code: 'UNAUTHENTICATED', status: 401, message: 'Sila log masuk' });
  if (!s.perms.has(`${def.permission}.view`)) return apiError({ code: 'FORBIDDEN', status: 403, message: 'Tiada kebenaran' });
  const row = await getRecord(def, id);
  return row ? NextResponse.json({ data: row }) : apiError({ code: 'NOT_FOUND', status: 404, message: 'Tidak dijumpai' });
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { entity, id } = await params;
  const def = getEntity(entity);
  if (!def || !UUID.test(id)) return apiError({ code: 'NOT_FOUND', status: 404, message: 'Tidak dijumpai' });
  let body: unknown;
  try { body = await req.json(); } catch { return apiError({ code: 'VALIDATION', status: 400, message: 'JSON tidak sah' }); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return apiError({ code: 'VALIDATION', status: 400, message: 'Badan permintaan mesti objek JSON' });
  const res = await updateRecord(def.key, id, body as RawInput, req.headers.get('x-audit-reason') ?? undefined);
  return res.ok ? NextResponse.json({ data: { id } }) : apiError(res.error, res.fieldErrors);
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const { entity, id } = await params;
  const def = getEntity(entity);
  if (!def || !UUID.test(id)) return apiError({ code: 'NOT_FOUND', status: 404, message: 'Tidak dijumpai' });
  const res = await setDeleted(def.key, id, true, req.headers.get('x-audit-reason') ?? '');
  return res.ok ? new NextResponse(null, { status: 204 }) : apiError(res.error, res.fieldErrors);
}
