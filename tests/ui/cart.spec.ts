import { test, expect } from '../../src/fixtures';

const BACKPACK = 'Sauce Labs Backpack';
const BIKE_LIGHT = 'Sauce Labs Bike Light';

test.describe('Cart', () => {
  test('add and remove items updates badge and cart contents', async ({ page, loggedIn, cartPage }) => {
    await loggedIn.addToCart(BACKPACK);
    await loggedIn.addToCart(BIKE_LIGHT);
    await expect(loggedIn.cartBadge).toHaveText('2');

    await loggedIn.openCart();
    await expect(page).toHaveURL(/cart\.html/);
    await expect(cartPage.itemNames).toHaveText([BACKPACK, BIKE_LIGHT]);

    await cartPage.remove(BACKPACK);
    await expect(cartPage.itemNames).toHaveText([BIKE_LIGHT]);
    await expect(loggedIn.cartBadge).toHaveText('1');
  });

  test('cart survives a page reload', async ({ page, loggedIn }) => {
    await loggedIn.addToCart(BACKPACK);
    await expect(loggedIn.cartBadge).toHaveText('1');

    await page.reload();

    await expect(loggedIn.cartBadge).toHaveText('1');
    await expect(loggedIn.item(BACKPACK).getByRole('button', { name: 'Remove' })).toBeVisible();
  });
});
