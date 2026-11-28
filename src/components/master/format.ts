import type { FieldDef } from '@/lib/pure/entities.ts';

/** Paparan nilai medan dalam jadual / butiran (teks biasa). */
export function displayValue(f: FieldDef, row: Record<string, unknown>): string {
  if (f.kind === 'ref') {
    const ref = row[`${f.name}__ref`] as Record<string, unknown> | null | undefined;
    return ref ? String(ref[f.ref!.labelColumn] ?? '') : '';
  }
  const v = row[f.name];
  if (v === null || v === undefined || v === '') return '';
  if (f.kind === 'boolean') return v ? 'Ya' : 'Tidak';
  if (f.kind === 'enum') return f.options?.find(([o]) => o === v)?.[1] ?? String(v);
  if (f.kind === 'money') return `RM ${Number(v).toLocaleString('ms-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (f.kind === 'number' || f.kind === 'integer') return Number(v).toLocaleString('ms-MY');
  if (f.kind === 'date') return new Date(String(v) + 'T00:00:00').toLocaleDateString('ms-MY');
  if (f.kind === 'time') return String(v).slice(0, 5);
  return String(v);
}
