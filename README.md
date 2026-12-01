# All Right — QA Automation test task

Playwright + TypeScript tests for:
- **UI:** [saucedemo.com](https://www.saucedemo.com) (`standard_user`)
- **API:** [restful-booker](https://restful-booker.herokuapp.com/apidoc)

Written together with an AI agent (Claude Code) and refined after independent review. Agent instructions: [`CLAUDE.md`](CLAUDE.md), process and agent mistakes: [`AI_WORKLOG.md`](AI_WORKLOG.md).

## Run

Requires Node.js 22+.

```bash
npm ci
npx playwright install chromium
npm test             # all tests
npm run test:ui      # UI only
npm run test:api     # API only
npm run test:layout  # optional layout checks, not part of npm test / CI
npm run typecheck
npm run report       # open the last HTML report
```

Filter by tag:
- `npx playwright test --grep @negative` — passing negative tests
- `npx playwright test --grep @bug` — known-bug tests (`test.fail()`)
- `npx playwright test --grep-invert @bug` — exclude known-bug tests

Base URLs and demo credentials can be overridden with env vars: `UI_BASE_URL`, `API_BASE_URL`, `SAUCE_PASSWORD`, `BOOKER_USERNAME`, `BOOKER_PASSWORD`. Defaults are the public demo values.

## CI

GitHub Actions ([`.github/workflows/tests.yml`](.github/workflows/tests.yml)) runs on every push and PR (with `concurrency` deduplicating PR branch pushes): install → typecheck → all tests. The HTML report is uploaded as the `playwright-report` artifact (kept 14 days), including traces and screenshots of failed tests.

## Structure

```
src/
  pages/            page objects (Login, Inventory, Cart, Checkout)
  api/              BookingClient — thin wrapper over APIRequestContext
  data/             users, booking builder
  fixtures.ts       page objects, logged-in state, API client, booking cleanup (Set<number>)
tests/
  ui/               login, catalog, cart, checkout
  api/              CRUD flow, negative cases
  layout/           optional layout checks (playwright.layout.config.ts, not in CI)
scripts/
  generate-test.mjs bonus AI test-generation CLI (case markdown -> verified .spec.ts)
bonus/
  cases/            sample plain-text test cases
  runs/             raw output of every generator attempt (code + verification log)
  EXAMPLES.md       3 examples from real generator runs
```

## Coverage

### UI — 12 tests

| Area | Test | Type |
|---|---|---|
| Login | standard user logs in and sees 6 products | positive |
| Login | locked out user gets an error | negative |
| Login | wrong password gets an error | negative |
| Login | after logout `/inventory.html` is not reachable by URL | positive |
| Catalog | product details (name, description, price) match the catalog card | positive |
| Catalog | sorting Z→A, A→Z, price low→high, high→low | positive |
| Cart | add 2 / remove 1 — badge and cart contents update | positive |
| Cart | cart survives page reload | positive |
| Checkout | 2 items → order placed, prices match catalog, subtotal = sum, tax > 0, total = subtotal + tax | positive |
| Checkout | missing postal code blocks checkout | negative |
| Checkout | empty cart cannot be checked out | known bug, BUG-UI-1 |
| Checkout | whitespace-only customer info is rejected | known bug, BUG-UI-2 |

### Additional: layout checks — 3 tests (outside task scope)

Kept out of `npm test` and CI on purpose. Run with `npm run test:layout` (separate config `playwright.layout.config.ts`, report in `playwright-report-layout/`).

| Test | Type |
|---|---|
| catalog product images load, are unique and not distorted | layout |
| login, catalog, cart, checkout step one: no horizontal overflow, clipped or overlapping controls (1280×720 and 375×812) | layout |
| catalog page exposes a semantic `<h1>` heading | known bug, BUG-UI-3 |

### API — 8 tests

| Test | Type |
|---|---|
| auth → create → read → PUT → PATCH (+ GET) → delete → 404 | positive flow |
| PUT without token → 403, booking unchanged | negative |
| DELETE with invalid token → 403, booking still exists | negative |
| GET non-existent id → 404 | negative |
| wrong password → 401 | known bug, BUG-API-1 |
| DELETE → 200/204 | known bug, BUG-API-2 |
| create without required fields → 400 | known bug, BUG-API-3 |
| create with checkout before checkin → 400 | known bug, BUG-API-4 |

### Known-bug tests

Tests tagged `@bug` assert the **expected** behavior and are marked `test.fail()`, so the suite stays green while the bug exists. When a bug gets fixed, the test starts passing, Playwright reports it as an unexpected pass, and the build goes red — a signal to remove `test.fail()`.

`test.fail()` is placed **immediately before the single failing bug assertion** (after setup and preparatory HTTP calls succeed), so network outages or broken fixtures still fail the build instead of masquerading as expected bug failures. The `bug` annotation in the report links each test to the bug ID below.

### Not covered (on purpose)

- Other saucedemo users (`problem_user`, `performance_glitch_user`, `error_user`, `visual_user`) — task scope is `standard_user`.
- Cross-browser: Chromium only to keep CI fast; adding Firefox/WebKit is one project entry each in the config.
- Pixel-diff visual regression and a full WCAG/axe audit. A few deterministic layout checks live in `tests/layout/` as an optional extra.
- Performance testing.
- Sidebar items "About" (external site) and "Reset App State".
- API: `GET /booking` list filters (covered as Bonus Example 3), `/ping`, Basic auth (it also works for PUT/DELETE), XML content type.
- API schema validation (would add zod/ajv; skipped within the 4h budget).
- restful-booker is a shared public sandbox and is reset periodically — tests create their own data and delete it after themselves, and never rely on existing ids.

## Bugs found

### BUG-UI-1: Order can be placed with an empty cart
**Severity:** Medium  
**Steps:**
1. Log in as `standard_user`.
2. Without adding products, open the cart.
3. Click **Checkout**, fill First Name / Last Name / Postal Code, click **Continue**.
4. Click **Finish**.

**Expected:** Checkout is blocked for an empty cart (disabled button or error message).  
**Actual:** Overview shows `Total: $0.00`, Finish shows "Thank you for your order!" — an empty order is placed.

### BUG-UI-2: Checkout form accepts whitespace-only values
**Severity:** Low  
**Steps:**
1. Log in as `standard_user`, add any product, open cart, click **Checkout**.
2. Enter three spaces in First Name, Last Name and Postal Code.
3. Click **Continue**.

**Expected:** Validation error, same as for empty fields.  
**Actual:** User proceeds to Checkout: Overview with blank customer data.

### BUG-UI-3: Pages lack a semantic `<h1>` heading
**Severity:** Low (found by the optional layout checks)  
**Steps:**
1. Log in as `standard_user` and open `/inventory.html` (or `/`, `/cart.html`).
2. Inspect the page heading hierarchy (`<h1>` elements / accessibility tree).

**Expected:** Each page exposes a visible semantic `<h1>` heading (e.g. `Products` as `<h1>`) for screen readers and document structure.  
**Actual:** `Products` is rendered as `<span class="title" data-test="title">`, and there are zero `<h1>` elements on the page.

### BUG-API-1: `POST /auth` with wrong credentials returns 200
**Severity:** Medium  
**Steps:** `POST /auth` with body `{"username":"admin","password":"wrong"}`.  
**Expected:** `401 Unauthorized`.  
**Actual:** `200 OK` with body `{"reason":"Bad credentials"}`. Clients must parse the body to detect a failed login.

### BUG-API-2: `DELETE /booking/{id}` returns `201 Created`
**Severity:** Low  
**Steps:**
1. Create a booking, get a token.
2. `DELETE /booking/{id}` with `Cookie: token=<token>`.
3. Repeat step 2 (verified manually via `curl`).

**Expected:** `200`/`204` on delete (automated); `404` on the second delete.  
**Actual:** `201 Created` (body `Created`) on delete; `405 Method Not Allowed` on the second delete.

### BUG-API-3: `POST /booking` with missing required fields returns 500
**Severity:** Medium  
**Steps:** `POST /booking` with body `{"firstname":"OnlyName"}`.  
**Expected:** `400 Bad Request` with a validation message.  
**Actual:** `500 Internal Server Error`, plain text body.

### BUG-API-4: `POST /booking` accepts invalid business data
**Severity:** Medium  
**Steps:** `POST /booking` with a valid body except one of:
- `bookingdates.checkout` earlier than `checkin` (`2027-05-10` → `2027-05-01`)
- `totalprice: -100`

**Expected:** `400 Bad Request`.  
**Actual:** `200 OK`, booking is created as sent.

### BUG-API-5: `POST /booking` silently corrupts invalid types
**Severity:** Medium (not automated)  
**Steps:** `POST /booking` with `"totalprice":"abc"`, `"depositpaid":"yes"`, `"checkin":"not-a-date"`, other fields valid.  
**Expected:** `400 Bad Request`.  
**Actual:** `200 OK`; stored booking has `totalprice: null`, `depositpaid: true`, `checkin: "0NaN-aN-aN"`.

## Bonus: AI test generator

[`scripts/generate-test.mjs`](scripts/generate-test.mjs) turns plain-text test cases into Playwright specs grounded in `CLAUDE.md` and existing Page Objects / `BookingClient`, then validates them with `tsc --noEmit` + `playwright test` (with an automatic repair retry). Providers: headless Claude Code (`claude -p`, default) or the Anthropic API (`ANTHROPIC_API_KEY`).

```bash
npm run generate -- bonus/cases/01-ui-continue-shopping.md --target ui
```

Every attempt is saved to `bonus/runs/<case>/`; [`bonus/EXAMPLES.md`](bonus/EXAMPLES.md) walks through 3 real runs.
