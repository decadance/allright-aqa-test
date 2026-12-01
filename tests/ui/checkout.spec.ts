import { test, expect } from '../../src/fixtures';
import { CheckoutPage } from '../../src/pages/CheckoutPage';

const customer = { firstName: 'Yaroslav', lastName: 'Test', postalCode: '65000' };
const ITEMS = ['Sauce Labs Backpack', 'Sauce Labs Bolt T-Shirt'];

test.describe('Checkout', () => {
  test('order with two items completes and totals add up', async ({ page, loggedIn, cartPage, checkoutPage }) => {
    const catalogPrices: number[] = [];
    for (const item of ITEMS) {
      catalogPrices.push(await loggedIn.priceOf(item));
      await loggedIn.addToCart(item);
    }
    await loggedIn.openCart();
    await cartPage.checkout();

    await checkoutPage.fillInfo(customer);
    await expect(page).toHaveURL(/checkout-step-two\.html/);
    await expect(checkoutPage.overviewItemNames).toHaveText(ITEMS);

    const overviewPrices = (await checkoutPage.overviewItemPrices.allTextContents()).map(CheckoutPage.money);
    const subtotal = CheckoutPage.money(await checkoutPage.subtotal.textContent());
    const tax = CheckoutPage.money(await checkoutPage.tax.textContent());
    const total = CheckoutPage.money(await checkoutPage.total.textContent());

    expect(overviewPrices).toEqual(catalogPrices);
    expect(subtotal).toBeCloseTo(catalogPrices.reduce((a, b) => a + b, 0), 2);
    expect(tax).toBeGreaterThan(0);
    expect(total).toBeCloseTo(subtotal + tax, 2);

    await checkoutPage.finishButton.click();
    await expect(page).toHaveURL(/checkout-complete\.html/);
    await expect(checkoutPage.completeHeader).toHaveText('Thank you for your order!');
    await expect(loggedIn.cartBadge).toHaveCount(0);
  });

  test('missing postal code blocks checkout', { tag: '@negative' }, async ({ page, loggedIn, cartPage, checkoutPage }) => {
    await loggedIn.addToCart(ITEMS[0]);
    await loggedIn.openCart();
    await cartPage.checkout();

    await checkoutPage.fillInfo({ ...customer, postalCode: '' });

    await expect(checkoutPage.error).toHaveText('Error: Postal Code is required');
    await expect(page).toHaveURL(/checkout-step-one\.html/);
  });
});

test.describe('Checkout: known bugs', { tag: '@bug' }, () => {
  test(
    'empty cart cannot be checked out',
    { annotation: { type: 'bug', description: 'BUG-UI-1' } },
    async ({ page, loggedIn, cartPage }) => {
      await loggedIn.openCart();
      await expect(cartPage.items).toHaveCount(0);

      // Avoid TimeoutError if fixed via disabled button so test.fail() still detects the fix.
      if (await cartPage.checkoutButton.isEnabled()) {
        await cartPage.checkout();
      }

      test.fail();
      await expect(page).toHaveURL(/cart\.html/);
    },
  );

  test(
    'whitespace-only customer info is rejected',
    { annotation: { type: 'bug', description: 'BUG-UI-2' } },
    async ({ page, loggedIn, cartPage, checkoutPage }) => {
      await loggedIn.addToCart(ITEMS[0]);
      await loggedIn.openCart();
      await cartPage.checkout();

      await checkoutPage.fillInfo({ firstName: '   ', lastName: '   ', postalCode: '   ' });

      test.fail();
      await expect(checkoutPage.error).toBeVisible();
      await expect(page).toHaveURL(/checkout-step-one\.html/);
    },
  );
});
