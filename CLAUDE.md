# CLAUDE.md

Instructions for the AI agent working in this repo.

## Project
Playwright + TypeScript tests for two public demo targets:
- UI: https://www.saucedemo.com (`standard_user`)
- API: https://restful-booker.herokuapp.com (docs: /apidoc)

## Layout
- `src/pages/` — page objects, one class per main page, locators in the constructor; one-off elements (e.g. sidebar logout, product detail back button) may stay inline in the spec
- `src/api/BookingClient.ts` — thin wrapper over `APIRequestContext`, returns raw `APIResponse`
- `src/data/` — test data and builders
- `src/fixtures.ts` — custom fixtures; tests import `test`/`expect` from here, not from `@playwright/test`
- `tests/ui/`, `tests/api/` — specs, mapped to Playwright projects `ui` and `api`
- `tests/layout/` — optional layout checks, own config `playwright.layout.config.ts`, not in `npm test` or CI
- `scripts/generate-test.mjs` & `bonus/` — optional AI test-generation CLI, its run logs and examples

## Rules
- Before writing an assertion about app behavior, check the real behavior first (curl / a quick Playwright run). Do not assume behavior from the docs or from memory.
- Locators: `getByTestId` (attribute is `data-test`) or `getByRole`. No CSS/XPath chains, no `nth()` unless order is the point of the test.
- No `waitForTimeout`, no hard sleeps. Use web-first assertions (`toHaveText`, `toHaveURL`, `toHaveCount`).
- Each test is independent: no shared state, no ordering between tests. API tests create their own data and clean it up via the `createdBookings` fixture.
- The API is a shared public sandbox: never touch bookings the test did not create.
- Known product bugs are covered with `test.fail()` plus a `bug` annotation pointing to the README bug ID. Call `test.fail()` immediately before the single failing bug assertion (after all setup and HTTP requests succeed) so setup/network failures still break the build. Never "fix" a test by asserting the buggy behavior as expected.
- Keep comments minimal; explain why, not what.
- After changes run `npx tsc --noEmit` and the affected project. Report what was run and the result; do not claim a test passes without running it.
- Do not commit or push. The human reviews and commits.
