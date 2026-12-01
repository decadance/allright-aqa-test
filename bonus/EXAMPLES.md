# Bonus: AI test-generation pipeline

Script: [`scripts/generate-test.mjs`](../scripts/generate-test.mjs). Zero-dependency Node 22 CLI.

**How it works**
1. Reads a plain-text test case (`bonus/cases/*.md`).
2. Builds a prompt from the case plus `CLAUDE.md`, `src/fixtures.ts` and the page objects (UI) or `BookingClient` + data builder (API).
3. Sends it to headless Claude Code (`claude -p`, prompt via stdin) or the Anthropic API.
4. Writes `tests/<target>/<case>.generated.spec.ts`, runs `tsc --noEmit` and then `playwright test` on that file.
5. On failure, sends the error back to the model and retries (`--retries`, default 1).
6. Saves every attempt (code + verification log) to [`bonus/runs/<case>/`](runs/).

```bash
npm run generate -- bonus/cases/01-ui-continue-shopping.md --target ui
npm run generate -- bonus/cases/03-api-filter-by-name.md --target api
npm run generate -- <case> --dry-run   # print the prompt, no LLM call
```

## Results (2026-12-01, provider `claude-cli`, Claude Code default model, Windows 11)

| Case | Attempts | typecheck | Playwright | Manual fixes |
|---|---|---|---|---|
| [01 — continue shopping](cases/01-ui-continue-shopping.md) | 1 | pass | pass (1.5s) | none |
| [02 — cancel checkout](cases/02-ui-checkout-cancel.md) | 1 | pass | pass (1.5s) | none |
| [03 — filter bookings by name](cases/03-api-filter-by-name.md) | 1 | pass | pass (950ms) | none |

Code below is copied unchanged from `bonus/runs/<case>/attempt-1.spec.ts.txt`.

## Example 1: continue shopping from cart (UI)

```ts
import { test, expect } from '../../src/fixtures';

const PRODUCT = 'Sauce Labs Backpack';

test.describe('Cart', () => {
  test('TC-01: continue shopping from cart preserves added items', async ({ page, loggedIn, cartPage }) => {
    await loggedIn.addToCart(PRODUCT);
    await expect(loggedIn.cartBadge).toHaveText('1');

    await loggedIn.openCart();
    await expect(page).toHaveURL(/cart\.html/);
    await expect(cartPage.itemNames).toHaveText([PRODUCT]);

    await cartPage.continueShoppingButton.click();

    await expect(page).toHaveURL(/inventory\.html/);
    await expect(loggedIn.title).toHaveText('Products');
    await expect(loggedIn.cartBadge).toHaveText('1');
    await expect(loggedIn.item(PRODUCT).getByRole('button', { name: 'Remove' })).toBeVisible();
    await expect(loggedIn.item(PRODUCT).getByRole('button', { name: 'Add to cart' })).toHaveCount(0);
  });
});
```

Review: uses the `loggedIn` fixture and page objects, web-first assertions only. It also checks the cart content before leaving the cart, which the case did not ask for but makes the test stronger. The last assertion (`Add to cart` count 0) is redundant next to `Remove` being visible; harmless, left as is.

## Example 2: cancel checkout from Overview (UI)

```ts
import { test, expect } from '../../src/fixtures';

const PRODUCT = 'Sauce Labs Bike Light';

test.describe('Checkout', () => {
  test('TC-02: cancel checkout from Overview preserves cart', async ({ page, loggedIn, cartPage, checkoutPage }) => {
    await loggedIn.addToCart(PRODUCT);
    await expect(loggedIn.cartBadge).toHaveText('1');

    await loggedIn.openCart();
    await expect(page).toHaveURL(/cart\.html/);
    await expect(cartPage.itemNames).toHaveText([PRODUCT]);

    await cartPage.checkout();
    await expect(page).toHaveURL(/checkout-step-one\.html/);
    await checkoutPage.fillInfo({ firstName: 'Jane', lastName: 'Doe', postalCode: '12345' });

    await expect(page).toHaveURL(/checkout-step-two\.html/);
    await expect(checkoutPage.overviewItemNames).toHaveText([PRODUCT]);

    // Overview Cancel is a one-off element, so it stays inline instead of going into CheckoutPage.
    await page.getByTestId('cancel').click();

    await expect(page).toHaveURL(/inventory\.html/);
    await expect(loggedIn.title).toHaveText('Products');
    await expect(loggedIn.cartBadge).toHaveText('1');
    await expect(loggedIn.item(PRODUCT).getByRole('button', { name: 'Remove' })).toBeVisible();

    await loggedIn.openCart();
    await expect(page).toHaveURL(/cart\.html/);
    await expect(cartPage.itemNames).toHaveText([PRODUCT]);
  });
});
```

Review: `cancel` is not in `CheckoutPage`, and the model kept it inline, which is exactly what the `CLAUDE.md` layout rule allows for one-off elements. It guessed `data-test="cancel"` correctly without seeing the page (saucedemo names test IDs consistently). It also reopened the cart to prove the item is still there, a step beyond the case's "badge still shows 1".

## Example 3: filter bookings by guest name (API)

```ts
import { test, expect } from '../../src/fixtures';
import { buildBooking } from '../../src/data/booking';

test.describe('TC-03: Filter bookings by guest name', () => {
  test('GET /booking?firstname&lastname returns the created booking id', async ({ api, createdBookings }) => {
    // A unique lastname too, so the filter cannot match other sandbox data by chance.
    const booking = buildBooking({ lastname: `AllRight${Math.random().toString(36).slice(2, 8)}` });

    const createRes = await api.create(booking);
    expect(createRes.status()).toBe(200);
    const { bookingid } = await createRes.json();
    expect(typeof bookingid).toBe('number');
    createdBookings.add(bookingid);

    const listRes = await api.list({ firstname: booking.firstname, lastname: booking.lastname });
    expect(listRes.status()).toBe(200);
    expect(listRes.headers()['content-type']).toContain('application/json');

    const body = await listRes.json();
    expect(Array.isArray(body)).toBe(true);
    expect(body).toContainEqual({ bookingid });
  });
});
```

Review: registers the booking in `createdBookings` right after creation, so cleanup works even if the filter check fails. `buildBooking()` already randomizes `firstname`, so the extra random `lastname` is belt-and-braces against the shared sandbox, not strictly required.

## Takeaways

- **All three passed on the first attempt, so the repair loop was not exercised here.** It is implemented (error output goes back to the model, up to `--retries` times), but these runs don't prove it works.
- **First-try success comes mostly from context, not the model alone.** The cases describe flows on pages that already have page objects and fixtures, and `CLAUDE.md` fixes the style. A case on an unmodeled page or one that hits a known bug would be a harder test.
- **Risk to watch:** a repair loop that only sees "test failed" could "fix" a test by asserting buggy behavior (e.g. a case for empty-cart checkout, BUG-UI-1). `CLAUDE.md` forbids it, but a human still has to review generated tests before they go into the suite.
- Generated specs are gitignored (`tests/**/*.generated.spec.ts`) and are not part of the main suite; the evidence is in `bonus/runs/`.
