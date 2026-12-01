import { test as base, expect } from '@playwright/test';
import { BookingClient } from './api/BookingClient';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { InventoryPage } from './pages/InventoryPage';
import { LoginPage } from './pages/LoginPage';
import { users } from './data/users';

interface UiFixtures {
  loginPage: LoginPage;
  inventoryPage: InventoryPage;
  cartPage: CartPage;
  checkoutPage: CheckoutPage;
  loggedIn: InventoryPage;
}

interface ApiFixtures {
  api: BookingClient;
  createdBookings: Set<number>;
}

export const test = base.extend<UiFixtures & ApiFixtures>({
  loginPage: async ({ page }, use) => use(new LoginPage(page)),
  inventoryPage: async ({ page }, use) => use(new InventoryPage(page)),
  cartPage: async ({ page }, use) => use(new CartPage(page)),
  checkoutPage: async ({ page }, use) => use(new CheckoutPage(page)),

  loggedIn: async ({ page, loginPage, inventoryPage }, use) => {
    await loginPage.goto();
    await loginPage.login(users.standard);
    await expect(page).toHaveURL(/inventory\.html/);
    await expect(inventoryPage.items.first()).toBeVisible();
    await use(inventoryPage);
  },

  api: async ({ request }, use) => use(new BookingClient(request)),

  // Bookings registered here are removed after the test, even if it fails midway.
  createdBookings: async ({ api }, use) => {
    const ids = new Set<number>();
    await use(ids);
    if (ids.size === 0) return;
    const token = await api.login();
    // APIResponse does not throw on 4xx/5xx, so check the status as well as network errors.
    for (const id of ids) {
      try {
        const res = await api.delete(id, token);
        if (!res.ok()) console.warn(`Failed to clean up booking ${id}: HTTP ${res.status()}`);
      } catch (err) {
        console.warn(`Failed to clean up booking ${id}:`, err);
      }
    }
  },
});

export { expect };
