import { test, expect } from '../../src/fixtures';
import { buildBooking } from '../../src/data/booking';

test.describe('Booking CRUD flow', () => {
  test('auth → create → update → delete → booking is gone', async ({ api, createdBookings }) => {
    const token = await test.step('auth', async () => {
      const res = await api.auth();
      expect(res.status()).toBe(200);
      const { token } = await res.json();
      expect(token).toEqual(expect.any(String));
      expect(token.length).toBeGreaterThan(0);
      return token as string;
    });

    const original = buildBooking();
    const id = await test.step('create', async () => {
      const res = await api.create(original);
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(body.bookingid).toEqual(expect.any(Number));
      expect(body.booking).toEqual(original);
      createdBookings.add(body.bookingid);
      return body.bookingid as number;
    });

    await test.step('created booking is readable', async () => {
      const res = await api.get(id);
      expect(res.status()).toBe(200);
      expect(await res.json()).toEqual(original);
    });

    const updated = buildBooking({
      firstname: original.firstname,
      totalprice: 275,
      depositpaid: false,
      bookingdates: { checkin: '2027-04-10', checkout: '2027-04-12' },
      additionalneeds: 'Late checkout',
    });

    await test.step('full update (PUT)', async () => {
      const res = await api.update(id, updated, token);
      expect(res.status()).toBe(200);
      expect(await res.json()).toEqual(updated);
      expect(await (await api.get(id)).json()).toEqual(updated);
    });

    await test.step('partial update (PATCH)', async () => {
      const res = await api.partialUpdate(id, { totalprice: 300 }, token);
      expect(res.status()).toBe(200);
      const expectedAfterPatch = { ...updated, totalprice: 300 };
      expect(await res.json()).toEqual(expectedAfterPatch);

      const getRes = await api.get(id);
      expect(getRes.status()).toBe(200);
      expect(await getRes.json()).toEqual(expectedAfterPatch);
    });

    await test.step('delete', async () => {
      const res = await api.delete(id, token);
      // API returns 201 Created on delete; see BUG-API-2.
      expect(res.ok()).toBe(true);
      createdBookings.delete(id);
    });

    await test.step('deleted booking is not found', async () => {
      const res = await api.get(id);
      expect(res.status()).toBe(404);
    });
  });
});
