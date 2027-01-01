# Testing Guide

## Frameworks

- **Vitest** — unit tests
- **Playwright** — E2E tests
- **jsdom** — browser environment for unit tests

## Running tests

```bash
# Unit tests
npm test
npm run test:watch

# Browser tests (builds the app first)
npm run test:e2e
npm run test:e2e:ui
npm run test:e2e:headed

# Smoke tests against a running site
PLAYWRIGHT_TEST_BASE_URL=https://example.workers.dev npm run test:smoke

# Type checking
npm run check
npm run lint
```

---

## Unit test structure

Unit tests live in two places:

- `src/lib/utils/` — pure utility functions tested alongside source
- `tests/unit/` — everything else (API endpoints, login, Spotify client, release script, helpers)

```
tests/unit/
├── api/
│   ├── analyze-image/analyze-image.test.ts
│   ├── auth/check.test.ts
│   └── spotify/
│       ├── create-playlist.test.ts
│       ├── recommend.test.ts
│       └── search-tracks.test.ts
├── auth/
│   └── login-flow.test.ts      — /auth/login and /auth/callback
├── server/
│   ├── ai.test.ts
│   └── session.test.ts         — the encrypted cookie and token renewal
├── lib/
│   └── spotify.test.ts
├── release.test.ts             — scripts/release.ts, including every rollback
└── helpers/
    ├── fixtures.ts
    ├── mocks.ts
    └── sveltekit-mocks.ts

src/lib/utils/
├── image.test.ts
└── mood-to-spotify.test.ts
```

Tests for server code that uses `crypto` start with `// @vitest-environment node`. The rest run in jsdom.

---

## Browser tests

There are two Playwright projects:

```
tests/
├── e2e/                       — the built app on the Workers runtime, with stand-ins
│   ├── core-flow.spec.ts      — upload → analyze → generate → save
│   ├── dashboard.spec.ts      — profile, top artists/tracks, recently played
│   ├── landing.spec.ts        — homepage, error states, demo button
│   ├── login.spec.ts          — login, renewal, logout, people Spotify refuses
│   ├── protected-routes.spec.ts
│   ├── fake-services.ts       — stands in for Spotify and OpenAI
│   ├── worker.env             — made-up secrets for the app under test
│   └── fixtures/
└── smoke/                     — needs only a running site
    └── smoke.spec.ts
```

### Stand-ins for Spotify and OpenAI

`tests/e2e/fake-services.ts` is a small server that answers like Spotify and OpenAI. The app is started with its addresses pointed there, so the tests log in the way a visitor does and nothing in the app is mocked. It copies the Spotify rules that have broken the app before:

- a refresh token stops working once a new one was sent
- people the owner hasn't added get a 403 on their first request, not during login
- endpoints Spotify removed answer 404

A test can change its behaviour with `resetServices(request, { tokenSeconds: 60 })` and see what the app asked for with `requestsTo(request, '/v1/me/playlists')`.

Spotify doesn't allow automated plays, so no test loads its player.

### Smoke tests

They run against previews and against each new version before visitors get it, so they can't need a Spotify account or change anything. They block requests to other companies' sites: a release shouldn't fail because one of those is down.

---

## Test configuration

`vitest.config.ts` runs `src/**` and `tests/unit/**`. `playwright.config.ts` runs the two browser projects, and starts the stand-ins and the app unless `PLAYWRIGHT_TEST_BASE_URL` points at a running site.

### `vitest-setup.ts`

Sets up Testing Library matchers and mocks for canvas/Image APIs used by image compression tests.

---

## CI/CD

Unit, browser and smoke tests run on every pull request, and again before a release. See [Deploying.md](./Deploying.md) and `.github/workflows/ci.yml`.

---

## Known limitations

- Svelte 5 component tests are not set up — the Testing Library integration needs updating for Svelte 5 runes.
