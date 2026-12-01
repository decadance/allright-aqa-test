export interface BookingDates {
  checkin: string;
  checkout: string;
}

export interface Booking {
  firstname: string;
  lastname: string;
  totalprice: number;
  depositpaid: boolean;
  bookingdates: BookingDates;
  additionalneeds?: string;
}

export function buildBooking(overrides: Partial<Booking> = {}): Booking {
  const suffix = Math.random().toString(36).slice(2, 8);
  return {
    firstname: `Test${suffix}`,
    lastname: 'AllRight',
    totalprice: 150,
    depositpaid: true,
    bookingdates: { checkin: '2027-03-01', checkout: '2027-03-05' },
    additionalneeds: 'Breakfast',
    ...overrides,
  };
}
