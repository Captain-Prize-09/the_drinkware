import { expect, test } from '@playwright/test';

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'admin@thedrinkware.local';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD;

test('browse a collection, filter, and open a product', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Insulated Bottles' }).first().click();
  await expect(page).toHaveURL(/\/shop\/insulated-bottles/);
  await page.getByLabel('In stock only').first().click();
  await expect(page).toHaveURL(/inStock=true/);
  await page.locator('a[href^="/product/"]').first().click();
  await expect(page.getByRole('button', { name: 'Add to bag' })).toBeVisible();
});

test('guest checkout creates a pending order and never marks it paid without Paystack', async ({ page }) => {
  await page.goto('/shop/everyday-sports-bottles?inStock=true');
  await page.locator('a[href^="/product/"]').first().click();
  await Promise.all([
    page.waitForResponse((r) => r.url().includes('/api/v1/cart/items') && r.request().method() === 'POST' && r.ok()),
    page.getByRole('button', { name: 'Add to bag' }).click(),
  ]);
  await page.goto('/checkout');

  await page.getByLabel('Full name').fill('Ada Test');
  await page.getByLabel('Email').fill(`e2e+${Date.now()}@example.com`);
  await page.getByLabel('Phone number').fill('08031234567');
  await page.getByLabel('University').selectOption({ index: 1 });
  await page.getByLabel('Address or landmark').fill('Faculty of Science, beside the library');
  const option = page.locator('input[name="zone"]').first();
  await expect(option).toBeVisible();
  await option.check();
  await expect(page.getByRole('button', { name: /^Pay ₦/ })).toBeVisible();
  await page.getByRole('button', { name: /^Pay ₦/ }).click();

  // With Paystack keys configured, the browser is sent to Paystack's hosted checkout.
  // Without keys (local dev), the order is still created and reserved, and shown as unpaid.
  await page.waitForURL((u) => u.hostname.includes('paystack') || u.pathname.startsWith('/order/'), { timeout: 30_000 });
  if (page.url().includes('/order/')) {
    await expect(page.getByText('Pending payment').first()).toBeVisible();
    await expect(page.getByText("This order hasn't been paid yet.")).toBeVisible();
  }
});

test('payment return page refuses an unknown reference', async ({ page }) => {
  await page.goto('/checkout/complete?reference=DW-NOT-A-REAL-REFERENCE');
  await expect(page.getByRole('heading', { name: /couldn’t check this payment|didn’t go through/ })).toBeVisible();
});

test('customer can register, see their account, and sign out', async ({ page }) => {
  const email = `student+${Date.now()}@example.com`;
  await page.goto('/register');
  await page.getByLabel('First name').fill('Tolu');
  await page.getByLabel('Last name').fill('Test');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill('Campus2026x');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole('heading', { name: 'Hi, Tolu' })).toBeVisible();
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/account$/); // customers are kept out of the admin
});

test('admin sees orders and inventory', async ({ page }) => {
  test.skip(!ADMIN_PASSWORD, 'Set E2E_ADMIN_PASSWORD to the seeded admin password');
  await page.goto('/login?next=/admin');
  await page.getByLabel('Email').fill(ADMIN_EMAIL);
  await page.getByLabel('Password').fill(ADMIN_PASSWORD!);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await page.getByRole('link', { name: 'Orders', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Orders', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Inventory', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Inventory' })).toBeVisible();
});
