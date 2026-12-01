import { test, expect } from '../../src/fixtures';
import { type SortOption } from '../../src/pages/InventoryPage';

test.describe('Catalog', () => {
  test('product details match the catalog card', async ({ page, loggedIn }) => {
    const card = loggedIn.items.first();
    const name = await card.getByTestId('inventory-item-name').textContent();
    const description = await card.getByTestId('inventory-item-desc').textContent();
    const price = await card.getByTestId('inventory-item-price').textContent();
    expect(name).toBeTruthy();
    expect(description).toBeTruthy();
    expect(price).toBeTruthy();

    await card.getByTestId('inventory-item-name').click();

    await expect(page).toHaveURL(/inventory-item\.html\?id=\d+/);
    // Wait for detail view mount: catalog and detail share inventory-item-* test IDs during SPA transition.
    await expect(page.getByTestId('back-to-products')).toBeVisible();
    await expect(page.getByTestId('inventory-item-name')).toHaveText(name!);
    await expect(page.getByTestId('inventory-item-desc')).toHaveText(description!);
    await expect(page.getByTestId('inventory-item-price')).toHaveText(price!);

    await page.getByTestId('back-to-products').click();
    await expect(page).toHaveURL(/inventory\.html/);
  });

  test('sorting reorders products by name and price', async ({ loggedIn }) => {
    await expect(loggedIn.items).toHaveCount(6);
    const names = await loggedIn.names();
    const prices = await loggedIn.prices();

    const cases: { option: SortOption; check: () => Promise<void> }[] = [
      {
        option: 'za',
        check: async () => await expect(loggedIn.itemNames).toHaveText([...names].sort().reverse()),
      },
      {
        option: 'az',
        check: async () => await expect(loggedIn.itemNames).toHaveText([...names].sort()),
      },
      {
        option: 'lohi',
        check: async () => await expect.poll(() => loggedIn.prices()).toEqual([...prices].sort((a, b) => a - b)),
      },
      {
        option: 'hilo',
        check: async () => await expect.poll(() => loggedIn.prices()).toEqual([...prices].sort((a, b) => b - a)),
      },
    ];

    for (const { option, check } of cases) {
      await test.step(`sort: ${option}`, async () => {
        await loggedIn.sortBy(option);
        await expect(loggedIn.sortSelect).toHaveValue(option);
        await check();
      });
    }
  });
});
