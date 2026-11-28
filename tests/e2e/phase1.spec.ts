/**
 * Ujian hujung-ke-hujung Gate Fasa 1 (Playwright).
 * Prasyarat: persekitaran staging dengan syarikat DEMO + pengguna ujian
 * (lihat docs/TESTING.md). Kata laluan diberi melalui pembolehubah persekitaran.
 *   E2E_BASE_URL, E2E_PASSWORD, E2E_ADMIN, E2E_GM, E2E_AGENT, E2E_SE
 */
import { test, expect, type Page } from '@playwright/test';

const pw = process.env.E2E_PASSWORD ?? '';
const users = {
  admin: process.env.E2E_ADMIN ?? 'admin@demo.test',
  gm: process.env.E2E_GM ?? 'gm@demo.test',
  agent: process.env.E2E_AGENT ?? 'ag1@demo.test',
  se: process.env.E2E_SE ?? 'se@demo.test',
};

async function login(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('E-mel').fill(email);
  await page.getByLabel('Kata laluan').fill(pw);
  await page.getByRole('button', { name: 'Log masuk' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
}

test('log masuk gagal memberi mesej umum', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('E-mel').fill('tiada@demo.test');
  await page.getByLabel('Kata laluan').fill('salah-salah-salah');
  await page.getByRole('button', { name: 'Log masuk' }).click();
  await expect(page.getByRole('alert')).toHaveText('E-mel atau kata laluan tidak sah');
});

test('Super Admin mencipta SKU, menyunting dan melihat sejarah audit', async ({ page }) => {
  await login(page, users.admin);
  await page.goto('/master/items/new');
  const code = `FG-E2E-${Date.now().toString().slice(-6)}`;
  await page.getByLabel('Kod SKU').fill(code);
  await page.getByLabel('Nama produk').fill('Produk E2E (DEMO)');
  await page.getByLabel('Jenis', { exact: true }).selectOption('FINISHED');
  await page.getByLabel('Unit asas').selectOption({ label: 'PCS' });
  await page.getByLabel('Jejak tarikh luput').check();
  await page.getByLabel('Hayat simpanan (hari)').fill('120');
  await page.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByText('Disimpan.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Produk E2E (DEMO)' })).toBeVisible();

  await page.getByRole('link', { name: 'Sunting' }).click();
  await page.getByLabel('Nama produk').fill('Produk E2E v2 (DEMO)');
  await page.getByLabel(/Sebab perubahan/).fill('Ujian E2E');
  await page.getByRole('button', { name: 'Simpan' }).click();
  const history = page.getByRole('region', { name: 'Sejarah aktiviti' });
  await expect(history.getByText('Dikemas kini')).toBeVisible();
  await expect(history.getByText('Sebab: Ujian E2E')).toBeVisible();
});

test('kod SKU pendua ditolak dengan mesej pada medan', async ({ page }) => {
  await login(page, users.admin);
  await page.goto('/master/items/new');
  await page.getByLabel('Kod SKU').fill('RM-A');
  await page.getByLabel('Nama produk').fill('Pendua');
  await page.getByLabel('Jenis', { exact: true }).selectOption('RAW');
  await page.getByLabel('Unit asas').selectOption({ label: 'KG' });
  await page.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByText('Kod SKU sudah digunakan')).toBeVisible();
});

test('ejen dihantar ke portal dan tidak boleh membuka modul staf', async ({ page }) => {
  await login(page, users.agent);
  await expect(page).toHaveURL(/\/portal/);
  await expect(page.getByText('Katalog produk')).toBeVisible();
  await page.goto('/master/suppliers');
  await expect(page).toHaveURL(/\/portal|\/no-access/);
  const api = await page.request.get('/api/v1/suppliers');
  expect(api.status()).toBe(403);
});

test('sales executive hanya melihat ejen yang ditugaskan', async ({ page }) => {
  await login(page, users.se);
  await page.goto('/master/agents');
  await expect(page.getByRole('link', { name: 'AG-0001' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'AG-0002' })).toHaveCount(0);
});

test('GM nampak menu Pengguna (baca sahaja) tetapi tidak boleh mengubah Tetapan', async ({ page }) => {
  await login(page, users.gm);
  await expect(page.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('link', { name: 'Pengguna' })).toHaveCount(1);
  await page.goto('/settings/general');
  await expect(page.getByRole('button', { name: 'Simpan' })).toHaveCount(0);
});
