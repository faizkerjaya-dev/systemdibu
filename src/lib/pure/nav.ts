/**
 * Menu sisi. Item dipaparkan hanya jika pengguna memegang kebenarannya.
 * Modul fasa akan datang ditanda `phase` dan tidak dipaparkan sehingga dibina.
 */
import type { PermissionSet } from './permissions.ts';
import { ENTITY_LIST } from './entities.ts';

export interface NavItem {
  label: string;
  href: string;
  permission: string | string[];   // salah satu mencukupi
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const PHASE_1_NAV: NavGroup[] = [
  { label: 'Utama', items: [{ label: 'Dashboard', href: '/dashboard', permission: 'dashboard.view' }] },
  ...(['Organisasi', 'Produk', 'Gudang', 'Pembelian', 'Jualan'] as const).map((group) => ({
    label: group,
    items: ENTITY_LIST.filter((e) => e.group === group).map((e) => ({
      label: e.title,
      href: `/master/${e.key}`,
      permission: `${e.permission}.view`,
    })),
  })),
  {
    label: 'Sistem',
    items: [
      { label: 'Pengguna', href: '/settings/users', permission: 'user.view' },
      { label: 'Peranan & kebenaran', href: '/settings/roles', permission: 'role.view' },
      { label: 'Tetapan', href: '/settings/general', permission: 'settings.view' },
      { label: 'Audit log', href: '/audit', permission: 'audit.view' },
    ],
  },
];

export function visibleNav(perms: PermissionSet, nav: NavGroup[] = PHASE_1_NAV): NavGroup[] {
  return nav
    .map((g) => ({
      ...g,
      items: g.items.filter((i) => (Array.isArray(i.permission) ? perms.hasAny(...i.permission) : perms.has(i.permission))),
    }))
    .filter((g) => g.items.length > 0);
}

/** Laluan rumah selepas log masuk: portal untuk ejen/distributor, dashboard atau menu pertama untuk staf */
export function homePath(perms: PermissionSet, userType: 'STAFF' | 'AGENT' | 'DISTRIBUTOR'): string {
  if (userType !== 'STAFF') return '/portal';
  if (perms.has('dashboard.view')) return '/dashboard';
  const first = visibleNav(perms)[0]?.items[0];
  return first ? first.href : '/no-access';
}
