# TC-03: Filter bookings by guest name

Target: API (`restful-booker`)

## Steps
1. Create a new booking with a unique `firstname` and `lastname`.
2. Send `GET /booking?firstname=<firstname>&lastname=<lastname>`.

## Expected result
- `GET /booking` returns `200 OK` with a JSON array.
- The array contains `{ "bookingid": <created id> }`.
- Created booking is cleaned up after the test via `createdBookings`.
