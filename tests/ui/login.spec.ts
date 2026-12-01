import { test, expect } from '../../src/fixtures';
import { users } from '../../src/data/users';

test.describe('Login', () => {
  test.describe('form', () => {
    test.beforeEach(async ({ loginPage }) => {
      await loginPage.goto();
    });

    test('standard user logs in and sees the catalog', async ({ page, loginPage, inventoryPage }) => {
      await loginPage.login(users.standard);

      await expect(page).toHaveURL(/inventory\.html/);
      await expect(inventoryPage.title).toHaveText('Products');
      await expect(inventoryPage.items).toHaveCount(6);
    });

    test('locked out user is rejected with an error', { tag: '@negative' }, async ({ page, loginPage }) => {
      await loginPage.login(users.lockedOut);

      await expect(loginPage.error).toHaveText('Epic sadface: Sorry, this user has been locked out.');
      await expect(page).not.toHaveURL(/inventory\.html/);
    });

    test('wrong password is rejected with an error', { tag: '@negative' }, async ({ page, loginPage }) => {
      await loginPage.login(users.standard, 'wrong_password');

      await expect(loginPage.error).toHaveText(
        'Epic sadface: Username and password do not match any user in this service',
      );
      await expect(page).not.toHaveURL(/inventory\.html/);
    });
  });

  test('after logout the catalog is not reachable by URL', async ({ page, loggedIn, loginPage }) => {
    await page.getByRole('button', { name: 'Open Menu' }).click();
    await page.getByTestId('logout-sidebar-link').click();
    await expect(loginPage.loginButton).toBeVisible();

    await page.goto('/inventory.html');
    await expect(loginPage.error).toHaveText(
      "Epic sadface: You can only access '/inventory.html' when you are logged in.",
    );
  });
});
