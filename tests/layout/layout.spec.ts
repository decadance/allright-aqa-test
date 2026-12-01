import { type Page } from '@playwright/test';
import { test, expect } from '../../src/fixtures';
import { users } from '../../src/data/users';

const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 720 },
  { name: 'mobile', width: 375, height: 812 },
] as const;

async function assertCleanLayout(page: Page, contextLabel: string) {
  const layout = await page.evaluate(() => {
    const controls = [...document.querySelectorAll('button, input[type="submit"], select')]
      .filter((el) => {
        if (el.closest('.bm-menu-wrap[aria-hidden="true"]')) return false;
        const style = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        return style.visibility !== 'hidden' && style.display !== 'none' && rect.width > 0 && rect.height > 0;
      })
      .map((el) => {
        const r = el.getBoundingClientRect();
        return {
          label: (el.textContent || (el as HTMLInputElement).value || el.getAttribute('data-test') || el.tagName).trim(),
          left: Math.round(r.left),
          right: Math.round(r.right),
          top: Math.round(r.top),
          bottom: Math.round(r.bottom),
        };
      });

    const overlaps: [string, string][] = [];
    for (let i = 0; i < controls.length; i++) {
      for (let j = i + 1; j < controls.length; j++) {
        const a = controls[i];
        const b = controls[j];
        if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) {
          overlaps.push([a.label, b.label]);
        }
      }
    }

    const clipped = controls
      .filter((c) => c.left < 0 || c.right > window.innerWidth + 1)
      .map((c) => `${c.label} (${c.left}..${c.right})`);

    return {
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      overlaps,
      clipped,
    };
  });

  expect(layout.overflowX, `${contextLabel}: horizontal overflow (${layout.scrollWidth} > ${layout.innerWidth})`).toBe(
    false,
  );
  expect(layout.clipped, `${contextLabel}: controls clipped outside viewport`).toEqual([]);
  expect(layout.overlaps, `${contextLabel}: overlapping interactive controls`).toEqual([]);
}

test.describe('Layout & UI integrity', { tag: '@layout' }, () => {
  test('catalog product images load cleanly without distortion or duplicates', async ({ page, loggedIn }) => {
    const itemImages = loggedIn.items.locator('img');
    await expect(itemImages).toHaveCount(6);

    await expect
      .poll(async () =>
        page.evaluate(() =>
          [...document.querySelectorAll('[data-test="inventory-item"] img')].every(
            (img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0,
          ),
        ),
      )
      .toBe(true);

    const images = await itemImages.evaluateAll((els) =>
      els.map((el) => {
        const img = el as HTMLImageElement;
        const rect = img.getBoundingClientRect();
        return {
          alt: img.alt,
          src: img.getAttribute('src'),
          naturalRatio: img.naturalWidth / img.naturalHeight,
          renderedRatio: rect.width / rect.height,
          width: rect.width,
          height: rect.height,
        };
      }),
    );

    const uniqueSrcs = new Set(images.map((i) => i.src));
    expect(uniqueSrcs.size).toBe(6);

    for (const img of images) {
      expect(img.width, `${img.alt} rendered width`).toBeGreaterThan(0);
      expect(img.height, `${img.alt} rendered height`).toBeGreaterThan(0);
      expect(Math.abs(img.naturalRatio - img.renderedRatio), `${img.alt} aspect ratio distortion`).toBeLessThan(0.1);
    }
  });

  test('key pages have no horizontal overflow or overlapping controls on desktop and mobile', async ({
    page,
    loginPage,
    inventoryPage,
    cartPage,
    checkoutPage,
  }) => {
    await loginPage.goto();
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await assertCleanLayout(page, `login (${vp.name})`);
    }

    await page.setViewportSize({ width: 1280, height: 720 });
    await loginPage.login(users.standard);
    await expect(page).toHaveURL(/inventory\.html/);
    await expect(inventoryPage.items).toHaveCount(6);

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await assertCleanLayout(page, `inventory (${vp.name})`);
    }

    await inventoryPage.addToCart('Sauce Labs Backpack');
    await inventoryPage.openCart();
    await expect(cartPage.checkoutButton).toBeVisible();
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await assertCleanLayout(page, `cart (${vp.name})`);
    }

    await cartPage.checkout();
    await expect(checkoutPage.continueButton).toBeVisible();
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await assertCleanLayout(page, `checkout-step-one (${vp.name})`);
    }
  });
});

test.describe('Layout: known bugs', { tag: ['@layout', '@bug'] }, () => {
  test(
    'catalog page exposes a semantic h1 heading',
    { annotation: { type: 'bug', description: 'BUG-UI-3' } },
    async ({ page, loggedIn }) => {
      await expect(loggedIn.title).toHaveText('Products');

      test.fail();
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    },
  );
});
