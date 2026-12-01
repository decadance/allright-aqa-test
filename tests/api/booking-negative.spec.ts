import { test, expect } from '../../src/fixtures';
import { type BookingClient } from '../../src/api/BookingClient';
import { buildBooking } from '../../src/data/booking';

async function createTrackedBooking(
  api: BookingClient,
  createdBookings: Set<number>,
  payload = buildBooking(),
): Promise<number> {
  const res = await api.create(payload);
  expect(res.status()).toBe(200);
  const body = await res.json();
  expect(body.bookingid).toEqual(expect.any(Number));
  createdBookings.add(body.bookingid);
  return body.bookingid as number;
}

test.describe('Booking negative cases', { tag: '@negative' }, () => {
  test('update without token is forbidden and booking stays unchanged', async ({ api, createdBookings }) => {
    const original = buildBooking();
    const bookingid = await createTrackedBooking(api, createdBookings, original);

    const res = await api.update(bookingid, buildBooking({ firstname: 'Hacker' }));

    expect(res.status()).toBe(403);
    const getRes = await api.get(bookingid);
    expect(getRes.status()).toBe(200);
    expect(await getRes.json()).toEqual(original);
  });

  test('delete with invalid token is forbidden and booking still exists', async ({ api, createdBookings }) => {
    const bookingid = await createTrackedBooking(api, createdBookings);

    const res = await api.delete(bookingid, 'invalid-token');

    expect(res.status()).toBe(403);
    expect((await api.get(bookingid)).status()).toBe(200);
  });

  test('non-existent booking returns 404', async ({ api }) => {
    const res = await api.get(999999999);

    expect(res.status()).toBe(404);
  });
});

test.describe('Booking: known bugs', { tag: '@bug' }, () => {
  test(
    'auth with wrong password returns 401',
    { annotation: { type: 'bug', description: 'BUG-API-1' } },
    async ({ api }) => {
      const res = await api.auth({ username: 'admin', password: 'wrong' });

      test.fail();
      expect(res.status()).toBe(401);
    },
  );

  test(
    'delete returns 200/204, not 201 Created',
    { annotation: { type: 'bug', description: 'BUG-API-2' } },
    async ({ api, createdBookings }) => {
      const bookingid = await createTrackedBooking(api, createdBookings);
      const token = await api.login();

      const res = await api.delete(bookingid, token);
      if (res.ok()) createdBookings.delete(bookingid);

      test.fail();
      expect([200, 204]).toContain(res.status());
    },
  );

  test(
    'create with missing required fields returns 400',
    { annotation: { type: 'bug', description: 'BUG-API-3' } },
    async ({ api, createdBookings }) => {
      const res = await api.create({ firstname: 'OnlyName' });
      if (res.ok()) createdBookings.add((await res.json()).bookingid);

      test.fail();
      expect(res.status()).toBe(400);
    },
  );

  test(
    'create with checkout before checkin is rejected',
    { annotation: { type: 'bug', description: 'BUG-API-4' } },
    async ({ api, createdBookings }) => {
      const res = await api.create(
        buildBooking({ bookingdates: { checkin: '2027-05-10', checkout: '2027-05-01' } }),
      );
      if (res.ok()) createdBookings.add((await res.json()).bookingid);

      test.fail();
      expect(res.status()).toBe(400);
    },
  );
});
