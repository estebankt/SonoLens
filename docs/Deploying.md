# Deploying

SonoLens runs on Cloudflare Workers. GitHub Actions builds it once per run, signs the build, and uses
that same build for the preview, the browser tests and the release.

## What happens to a change

**Pull request:** after lint, types and unit tests pass, the pull request gets a preview at its own
address and the browser tests run against the built app. Previews don't get the real secrets, so they
can't spend money on OpenAI. You can try the demo on them, but not log in.

**Merge to `main`:** `scripts/release.ts` moves visitors to the new version in steps.

| Traffic | Check |
|---|---|
| 0% | The smoke tests run against the new version. Visitors don't get it yet. |
| 10% | 150 ordinary requests. The release fails if one of them gets an error. |
| 100% | Ordinary requests have to come from the new version, 10 times in a row. |

If a step fails, everyone goes back to the version that was live before.

## Why pages contain all their files

During a release two versions share the traffic, and Cloudflare picks one for every request. A page
from the new version could ask for its script and reach the old one, which doesn't have it. So the
scripts, styles and images are built into the page (`bundleStrategy` in `svelte.config.js`). A smoke
test fails if a page asks for another file.

## First-time setup

You need a Cloudflare account, a Spotify app and an OpenAI key.

1. Put the production secrets in a file called `.env.cloudflare` (git ignores it):

   ```env
   SPOTIFY_CLIENT_ID=
   OPENAI_API_KEY=
   SESSION_SECRET=
   ```

   Make a new `SESSION_SECRET` with `openssl rand -base64 32`. Changing it later logs everyone out.

2. Create the Worker. This is the only release you do by hand:

   ```bash
   npx wrangler login
   npm run build
   npx wrangler deploy --secrets-file .env.cloudflare
   ```

   It prints the site's address, like `https://sonolens.your-name.workers.dev`.

3. Add that address, followed by `/auth/callback`, to the redirect URIs in the Spotify app's settings.

4. Create an API token on Cloudflare from the "Edit Cloudflare Workers" template, then tell GitHub:

   ```bash
   gh secret set CLOUDFLARE_API_TOKEN
   gh secret set CLOUDFLARE_ACCOUNT_ID
   gh variable set SITE_URL --body https://sonolens.your-name.workers.dev
   ```

GitHub never sees the Spotify, OpenAI or session secrets. Cloudflare keeps them.

## By hand

```bash
npx wrangler rollback                     # go back to the version before this one
npx wrangler versions secret put NAME     # change a secret, starting with the next release
npx wrangler tail                         # watch the live logs
```
