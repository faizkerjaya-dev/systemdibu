/**
 * Set kebenaran pengguna semasa, dibina daripada RPC my_permissions().
 * Digunakan untuk memaparkan/menyembunyikan menu & butang SAHAJA.
 * Keputusan sebenar sentiasa dibuat di pelayan (requirePermission + RLS).
 * Modul ini tulen (tiada import luar) supaya boleh diuji tanpa pakej.
 */
export type ScopeType = 'ALL' | 'DEPARTMENT' | 'WAREHOUSE' | 'ASSIGNED' | 'OWN_ACCOUNT';

export interface PermissionGrant {
  code: string;
  scope_type: ScopeType;
  scope_id: string | null;
}

const SCOPE_RANK: Record<ScopeType, number> = {
  ALL: 4,
  DEPARTMENT: 3,
  WAREHOUSE: 3,
  ASSIGNED: 2,
  OWN_ACCOUNT: 1,
};

export class PermissionSet {
  private readonly byCode = new Map<string, PermissionGrant[]>();

  constructor(grants: readonly PermissionGrant[]) {
    for (const g of grants) {
      const list = this.byCode.get(g.code) ?? [];
      list.push(g);
      this.byCode.set(g.code, list);
    }
  }

  /** Ada kebenaran ini dengan apa-apa skop? */
  has(code: string): boolean {
    return this.byCode.has(code);
  }

  /** Ada SEMUA kebenaran yang disenaraikan? */
  hasAll(...codes: string[]): boolean {
    return codes.every((c) => this.has(c));
  }

  /** Ada SEKURANG-KURANGNYA satu? */
  hasAny(...codes: string[]): boolean {
    return codes.some((c) => this.has(c));
  }

  /** Skop paling luas bagi kebenaran ini, atau null jika tiada. */
  widestScope(code: string): ScopeType | null {
    const list = this.byCode.get(code);
    if (!list) return null;
    return list.reduce<ScopeType>(
      (best, g) => (SCOPE_RANK[g.scope_type] > SCOPE_RANK[best] ? g.scope_type : best),
      list[0].scope_type,
    );
  }

  /** Id jabatan/gudang yang dibenarkan bagi skop tertentu. */
  scopeIds(code: string, scope: ScopeType): string[] {
    const ids = (this.byCode.get(code) ?? [])
      .filter((g) => g.scope_type === scope && g.scope_id)
      .map((g) => g.scope_id as string);
    return [...new Set(ids)];
  }

  /** Senarai kod unik (untuk paparan / penyahpepijatan). */
  codes(): string[] {
    return [...this.byCode.keys()].sort();
  }
}
