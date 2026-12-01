import { type APIRequestContext, type APIResponse } from '@playwright/test';
import { type Booking } from '../data/booking';

// Public demo credentials from the restful-booker API docs.
const ADMIN = {
  username: process.env.BOOKER_USERNAME ?? 'admin',
  password: process.env.BOOKER_PASSWORD ?? 'password123',
};

export class BookingClient {
  constructor(private readonly request: APIRequestContext) {}

  auth(credentials = ADMIN): Promise<APIResponse> {
    return this.request.post('/auth', { data: credentials });
  }

  async login(): Promise<string> {
    const res = await this.auth();
    if (!res.ok()) {
      throw new Error(`Auth failed with status ${res.status()}: ${await res.text()}`);
    }
    const body = await res.json();
    if (!body.token) throw new Error(`Auth failed: ${JSON.stringify(body)}`);
    return body.token;
  }

  private authHeaders(token?: string): Record<string, string> {
    return token ? { Cookie: `token=${token}` } : {};
  }

  list(params?: Record<string, string>): Promise<APIResponse> {
    return this.request.get('/booking', { params });
  }

  create(booking: unknown): Promise<APIResponse> {
    return this.request.post('/booking', { data: booking });
  }

  get(id: number | string): Promise<APIResponse> {
    return this.request.get(`/booking/${id}`);
  }

  update(id: number, booking: Booking, token?: string): Promise<APIResponse> {
    return this.request.put(`/booking/${id}`, { data: booking, headers: this.authHeaders(token) });
  }

  partialUpdate(id: number, patch: Partial<Booking>, token?: string): Promise<APIResponse> {
    return this.request.patch(`/booking/${id}`, { data: patch, headers: this.authHeaders(token) });
  }

  delete(id: number, token?: string): Promise<APIResponse> {
    return this.request.delete(`/booking/${id}`, { headers: this.authHeaders(token) });
  }
}
