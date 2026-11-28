import { NextResponse, type NextRequest } from 'next/server';
import { getSession } from '@/server/session';
import { listRecords } from '@/server/masters';
import { getEntity } from '@/lib/pure/entities.ts';
import { parseListQuery } from '@/lib/pure/list-query.ts';
import { toCsv } from '@/lib/pure/csv.ts';
import { displayValue } from '@/components/master/format';

/** Eksport CSV (penapis semasa) atau templat import kosong (?template=1). */
export async function GET(req: NextRequest, { params }: { params: Promise<{ entity: string }> }) {
  const def = getEntity((await params).entity);
  if (!def) return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Entiti tidak wujud' } }, { status: 404 });
  const s = await getSession();
  const template = req.nextUrl.searchParams.get('template') === '1';
  const need = template ? `${def.permission}.import` : `${def.permission}.export`;
  if (!s || !s.perms.has(need)) return NextResponse.json({ error: { code: 'FORBIDDEN', message: 'Tiada kebenaran' } }, { status: 403 });

  const headers = def.fields.map((f) => f.name);
  let rows: Record<string, unknown>[] = [];
  if (!template) {
    const q = { ...parseListQuery(def, Object.fromEntries(req.nextUrl.searchParams)), page: 1, pageSize: 100 };
    // Eksport sehingga 10,000 baris, 100 setiap kali (had PostgREST)
    for (let page = 1; page <= 100; page++) {
      const { rows: chunk, total } = await listRecords(def, { ...q, page });
      rows.push(...chunk);
      if (rows.length >= total || chunk.length === 0) break;
    }
    rows = rows.map((r) => Object.fromEntries(def.fields.map((f) => [f.name, f.kind === 'ref' ? displayValue(f, r) : r[f.name]])));
  }
  const body = '﻿' + toCsv(headers, rows);
  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(body, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${def.key}-${template ? 'templat' : stamp}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
