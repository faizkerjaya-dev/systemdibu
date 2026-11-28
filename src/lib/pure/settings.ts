/**
 * Skema tetapan yang diketahui. Setiap nilai disahkan sebelum disimpan supaya
 * tetapan yang salah (cth. ambang luput "abc") tidak merosakkan kiraan sistem.
 */
export type SettingKind = 'int' | 'number' | 'ratio' | 'bool' | 'string' | 'int_list' | 'limits';

export interface SettingDef {
  key: string;
  label: string;
  kind: SettingKind;
  min?: number;
  max?: number;
  group: string;
}

export const SETTINGS: SettingDef[] = [
  { key: 'company.fiscal_year_start_month', label: 'Bulan mula tahun kewangan', kind: 'int', min: 1, max: 12, group: 'Syarikat' },
  { key: 'locale.default', label: 'Bahasa lalai (ms / en)', kind: 'string', group: 'Syarikat' },
  { key: 'inventory.expiry_alert_days', label: 'Ambang amaran luput (hari, menurun)', kind: 'int_list', min: 1, max: 3650, group: 'Inventori' },
  { key: 'inventory.count_tolerance_pct', label: 'Toleransi kiraan stok (%)', kind: 'number', min: 0, max: 100, group: 'Inventori' },
  { key: 'inventory.adjustment_auto_approve_limit', label: 'Had pelarasan tanpa kelulusan (RM)', kind: 'number', min: 0, max: 1_000_000, group: 'Inventori' },
  { key: 'batch.number_pattern', label: 'Corak nombor batch', kind: 'string', group: 'Inventori' },
  { key: 'sales.agent_inactive_days', label: 'Ejen tidak aktif selepas (hari)', kind: 'int', min: 1, max: 365, group: 'Jualan' },
  { key: 'sales.unpaid_reservation_hours', label: 'Tempoh reservation order belum bayar (jam)', kind: 'int', min: 1, max: 720, group: 'Jualan' },
  { key: 'purchase.po_approval_limits', label: 'Had kelulusan PO mengikut peranan (RM)', kind: 'limits', group: 'Pembelian' },
  { key: 'kpi.score_cap', label: 'Had skor KPI (cth. 1.2 = 120%)', kind: 'number', min: 1, max: 2, group: 'KPI' },
  { key: 'kpi.score_floor', label: 'Lantai skor KPI (cth. 0.5)', kind: 'ratio', group: 'KPI' },
  { key: 'kpi.quality_gate_reject_rate', label: 'Kadar tolak yang menahan penarafan', kind: 'ratio', group: 'KPI' },
  { key: 'qc.require_separate_approver', label: 'Keputusan QC perlu pelulus berasingan', kind: 'bool', group: 'QC' },
];

export function settingDef(key: string): SettingDef | undefined {
  return SETTINGS.find((s) => s.key === key);
}

/** Sahkan teks input (dari borang) dan pulangkan nilai JSON, atau mesej ralat. */
export function parseSettingInput(def: SettingDef, text: string): { ok: true; value: unknown } | { ok: false; error: string } {
  const t = text.trim();
  const inRange = (n: number) => (def.min === undefined || n >= def.min) && (def.max === undefined || n <= def.max);
  switch (def.kind) {
    case 'int': {
      const n = Number(t);
      if (!Number.isInteger(n) || !inRange(n)) return { ok: false, error: `Nombor bulat antara ${def.min} dan ${def.max}` };
      return { ok: true, value: n };
    }
    case 'number': {
      const n = Number(t);
      if (t === '' || !Number.isFinite(n) || !inRange(n)) return { ok: false, error: `Nombor antara ${def.min} dan ${def.max}` };
      return { ok: true, value: n };
    }
    case 'ratio': {
      const n = Number(t);
      if (t === '' || !Number.isFinite(n) || n < 0 || n > 1) return { ok: false, error: 'Nilai antara 0 dan 1' };
      return { ok: true, value: n };
    }
    case 'bool':
      if (t === 'true' || t === 'false') return { ok: true, value: t === 'true' };
      return { ok: false, error: 'Pilih ya atau tidak' };
    case 'string':
      if (!t || t.length > 100) return { ok: false, error: 'Teks 1–100 aksara' };
      if (def.key === 'locale.default' && !['ms', 'en'].includes(t)) return { ok: false, error: 'ms atau en' };
      if (def.key === 'batch.number_pattern' && !/\{SEQ:\d\}/.test(t)) return { ok: false, error: 'Corak mesti mengandungi {SEQ:n}' };
      return { ok: true, value: t };
    case 'int_list': {
      const parts = t.split(/[,\s]+/).filter(Boolean).map(Number);
      if (parts.length === 0 || parts.some((n) => !Number.isInteger(n) || !inRange(n))) return { ok: false, error: 'Senarai nombor bulat, cth. 90, 60, 30' };
      const uniq = [...new Set(parts)].sort((a, b) => b - a);
      return { ok: true, value: uniq };
    }
    case 'limits': {
      let obj: unknown;
      try { obj = JSON.parse(t); } catch { return { ok: false, error: 'JSON tidak sah, cth. {"GM": 50000, "CEO": null}' }; }
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, error: 'Mesti objek peranan → had' };
      for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
        if (!/^[A-Z_]+$/.test(k)) return { ok: false, error: `Kod peranan tidak sah: ${k}` };
        if (v !== null && (typeof v !== 'number' || v < 0)) return { ok: false, error: `Had untuk ${k} mesti nombor ≥ 0 atau null` };
      }
      return { ok: true, value: obj };
    }
  }
}

/** Paparan nilai dalam borang */
export function settingToText(def: SettingDef, value: unknown): string {
  if (def.kind === 'int_list' && Array.isArray(value)) return value.join(', ');
  if (def.kind === 'limits') return JSON.stringify(value);
  return value === null || value === undefined ? '' : String(value);
}
