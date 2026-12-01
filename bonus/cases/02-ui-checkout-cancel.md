# TC-02: Cancel checkout from Overview preserves cart

Target: UI (`saucedemo.com`, `standard_user`)

## Steps
1. Log in as `standard_user`.
2. Add `Sauce Labs Bike Light` to the cart and open the cart.
3. Click **Checkout**, fill valid customer info (`First Name`, `Last Name`, `Postal Code`), and click **Continue**.
4. On Checkout: Overview (`/checkout-step-two.html`), click **Cancel**.

## Expected result
- User returns to the catalog (`/inventory.html`).
- Cart badge still shows `1` and the item remains in the cart.
