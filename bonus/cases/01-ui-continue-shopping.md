# TC-01: Continue shopping from cart preserves added items

Target: UI (`saucedemo.com`, `standard_user`)

## Steps
1. Log in as `standard_user`.
2. Add `Sauce Labs Backpack` to the cart.
3. Open the cart (`/cart.html`).
4. Click **Continue Shopping**.

## Expected result
- User returns to the catalog page (`/inventory.html`).
- Cart badge still shows `1`.
- `Sauce Labs Backpack` still displays the `Remove` button in the catalog.
