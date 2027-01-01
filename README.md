# SonoLens

![CI/CD Pipeline](https://github.com/estebankt/SonoLens/actions/workflows/ci.yml/badge.svg)

Turns the mood of a photo into a Spotify playlist. An OpenAI vision model reads the photo and suggests songs, and SonoLens finds them on Spotify.

**Live:** https://sonolens.estebankt.workers.dev/

---

## Architecture & Design Decisions

### Stateless by design

SonoLens has no database. Playlist state lives in Spotify. This eliminates a persistence layer entirely — the Spotify login is kept encrypted in an HTTP-only cookie, generated playlists are saved directly to the user's Spotify library, and the server holds no long-lived state between requests.

### From photo to playlist

The core flow has two steps:

1. **Photo → Mood:** A compressed image (512x512, JPEG 0.7) is submitted to an OpenAI vision model (`gpt-6-luna`) with a structured prompt. The model returns a `MoodAnalysis` object — mood tags, energy level, emotional descriptors, genre seeds, and 8–12 specific seed tracks. Image downsampling at this stage saves ~20–30% on token cost with negligible quality loss.

2. **Mood → Tracks:** The server searches Spotify for the suggested songs, five at a time, and leaves out the ones it can't find. This replaces Spotify's `/recommendations` endpoint, which proved unreliable and has since been deprecated in the API.

### OAuth 2.0 PKCE — no client secret in-flight

Spotify authentication uses PKCE: the server generates a `code_verifier` and sends Spotify only its hash. To exchange the authorization code for tokens, it has to show the original. There is no client secret to leak. Both tokens are encrypted (AES-GCM) in one HTTP-only cookie, so only a login that went through SonoLens is accepted, and a made-up cookie can't reach the endpoints that cost money.

Spotify's tokens last an hour. The server renews them five minutes early and stores the new refresh token Spotify sends back, because the old one stops working.

### A demo for everyone else

Spotify limits this app to its owner and five people they add. The demo (`/demo` route, `demo_mode` cookie) runs the whole flow with sample data and no login, so anyone can try it. It doesn't call OpenAI or Spotify's API.

### Cover upload can fail

Uploading the photo as the playlist's cover is treated as non-fatal: if it fails, the playlist is still saved.

---

## Core Tech Stack

| Layer | Technology |
|---|---|
| Framework | SvelteKit 2 (SSR + CSR hybrid) |
| Language | TypeScript (strict mode) |
| Styling | Tailwind CSS 4 |
| AI | OpenAI vision model (`gpt-6-luna`) |
| Music | Spotify Web API + Web Playback SDK |
| Unit Testing | Vitest 4 + Testing Library |
| E2E Testing | Playwright |
| Deployment | Cloudflare Workers |

---

## Engineering Standards

### Testing

Unit tests cover image processing, the Spotify client, the login session, the API endpoints and the release script.

Browser tests (Playwright) run the built app on the Workers runtime. A small local server stands in for Spotify and OpenAI, so the tests go through the real login, token renewal, search and save code. A separate set of smoke tests can check any running copy of the site, and every release has to pass them.

See [`docs/TestingGuide.md`](./docs/TestingGuide.md).

### CI/CD

- **Lint** and **unit tests** run in parallel on every pull request.
- **Build** runs once, and the result is signed. Every later job checks the signature and uses that build.
- **Preview:** each pull request gets its own address, without the production secrets, and has to pass the smoke tests there.
- **Browser tests** run against the same build.
- **Release:** a merge to `main` goes to 0% of visitors for smoke tests, then 10%, then 100%. If a step fails, everyone goes back to the previous version.

See [`docs/Deploying.md`](./docs/Deploying.md) for the setup and the reasoning.

### Linting & Formatting

ESLint with `@typescript-eslint` and the Svelte parser, enforced in CI. Prettier handles formatting. Both are required to pass before the build job runs.

---

## Getting Started

Requires Node 24.2 or newer, a Spotify app (redirect URI: `http://127.0.0.1:5173/auth/callback`) and an OpenAI API key. Spotify only allows apps whose owner has Premium.

```bash
git clone https://github.com/estebankt/SonoLens.git
cd SonoLens
npm install
cp .env.example .env   # then fill it in
```

```bash
npm run dev        # http://127.0.0.1:5173
npm run test       # unit tests
npm run test:e2e   # builds the app and runs the browser tests
npm run preview    # the built app on the Workers runtime
npm run check      # TypeScript
npm run lint       # ESLint + Prettier check
```

---

## Documentation

Detailed technical documentation is scoped to the relevant subdirectory rather than this file.

| Document | Contents |
|---|---|
| [`docs/Deploying.md`](./docs/Deploying.md) | Cloudflare setup, previews, how a release works |
| [`docs/TestingGuide.md`](./docs/TestingGuide.md) | Test structure, stand-ins for Spotify and OpenAI |
| [`docs/TestingPlan.md`](./docs/TestingPlan.md) | The original plan for browser tests, from when the site ran on Vercel |
| [`docs/CoveragePlan.md`](./docs/CoveragePlan.md) | Coverage targets by module |

---

## License

Unlicensed (private). Contact the maintainer for usage permissions.
