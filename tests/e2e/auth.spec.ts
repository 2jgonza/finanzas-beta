import { test, expect } from '@playwright/test';

const JORGE_EMAIL = 'jorgekranjcar@gmail.com';
const PAULA_EMAIL = 'paula.buleo.iranzo@gmail.com';
const DEV_PASSWORD = process.env.DEV_SEED_PASSWORD ?? 'FinanzasBeta2026!';

test.describe('Auth flows', () => {
  test('Jorge login shows home dashboard', async ({ page }) => {
    await page.goto('/login');
    await page.fill('#email', JORGE_EMAIL);
    await page.fill('#password', DEV_PASSWORD);
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL('/home');
    await expect(page.getByText('Patrimonio neto')).toBeVisible();
    await expect(page.getByText('Disponible real')).toBeVisible();
    await expect(page.getByText('Próximos compromisos')).toBeVisible();
  });

  test('Paula login does not show Jorge private data on home', async ({ page }) => {
    await page.goto('/login');
    await page.fill('#email', PAULA_EMAIL);
    await page.fill('#password', DEV_PASSWORD);
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL('/home');
    await expect(page.getByText('Patrimonio neto')).toBeVisible();
    await expect(page.getByText('Revolut remunerada')).not.toBeVisible();
    await expect(page.getByText('Revolut personal')).not.toBeVisible();
  });
});

test.describe('Navigation', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.fill('#email', JORGE_EMAIL);
    await page.fill('#password', DEV_PASSWORD);
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL('/home');
  });

  test('Wealth page loads from home', async ({ page }) => {
    await page.getByRole('link', { name: 'Detalle' }).click();
    await expect(page).toHaveURL('/wealth');
    await expect(page.getByText('Patrimonio actual')).toBeVisible();
  });

  test('Add expense shows savings consequence', async ({ page }) => {
    await page.goto('/add');
    await page.locator('input[type="number"]').first().fill('50');
    await page.locator('input[type="text"]').first().fill('Test consecuencia');
    await expect(page.getByText(/ahorro del mes/i)).toBeVisible();
  });
});
