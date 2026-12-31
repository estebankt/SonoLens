import { test, expect } from '@playwright/test';

/**
 * Checks that a running site works. Every release has to pass them before anyone sees it, so they
 * can't change anything and don't need a Spotify account.
 *
 * SMOKE_VERSION   only accept answers from this version, even while it gets 0% of the traffic
 * SMOKE_PREVIEW   the site is a pull request preview, where Spotify login is turned off
 */
const version = process.env.SMOKE_VERSION;
const isPreview = !!process.env.SMOKE_PREVIEW;

if (version) {
	test.use({
		extraHTTPHeaders: { 'Cloudflare-Workers-Version-Overrides': `sonolens="${version}"` }
	});
}

// During a release two versions share the traffic, and neither has the other's files. A page that
// loads scripts, styles or pictures separately would break for some visitors.
const separateFiles: string[] = [];
const answeredBy = new Set<string | undefined>();

test.beforeEach(async ({ page, baseURL }) => {
	separateFiles.length = 0;
	answeredBy.clear();

	const isOurs = (url: string) => new URL(url).origin === new URL(baseURL ?? '').origin;

	await page.route('**/*', (route) => {
		const request = route.request();
		// A release shouldn't fail because another company's site is down
		if (!isOurs(request.url())) return route.abort();

		if (['script', 'stylesheet', 'image', 'font'].includes(request.resourceType())) {
			separateFiles.push(request.url());
		}
		return route.continue();
	});

	page.on('response', (response) => {
		if (isOurs(response.url())) answeredBy.add(response.headers()['x-sonolens-version']);
	});
});

test.afterEach(() => {
	expect(separateFiles).toEqual([]);
	if (version) expect([...answeredBy]).toEqual([version]);
});

test('the right version answers', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByRole('heading', { name: 'SonoLens' })).toBeVisible();
	expect([...answeredBy]).toEqual([version ?? expect.any(String)]);
});

test('the demo goes from photo to playlist', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('link', { name: 'Try Demo' }).click();
	await expect(page).toHaveURL('/create');

	// A 1x1 image
	const buffer = Buffer.from(
		'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
		'base64'
	);
	await page
		.locator('input[type="file"]')
		.setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer });

	await page.getByRole('button', { name: 'Analyze Image' }).click();
	await page.getByRole('button', { name: 'Generate Playlist' }).click();
	await page.getByRole('button', { name: 'Save to Spotify' }).click();
	await expect(page.getByRole('heading', { name: 'Playlist Ready!' })).toBeVisible();
});

test('a made-up login is refused', async ({ request }) => {
	const response = await request.post('/api/analyze-image', {
		headers: { cookie: 'sonolens_session=made.up; spotify_access_token=made-up' },
		data: { image: 'aGk=', image_type: 'image/jpeg' }
	});
	answeredBy.add(response.headers()['x-sonolens-version']);
	expect(response.status()).toBe(401);
});

test('login leads to Spotify', async ({ request, baseURL }) => {
	const response = await request.get('/auth/login', { maxRedirects: 0 });
	answeredBy.add(response.headers()['x-sonolens-version']);
	const location = new URL(response.headers().location, baseURL);

	if (isPreview) {
		expect(location.search).toBe('?error=login_unavailable');
		return;
	}

	expect(location.pathname).toBe('/authorize');
	expect(location.searchParams.get('client_id')).toBeTruthy();
	expect(location.searchParams.get('redirect_uri')).toBe(`${baseURL}/auth/callback`);
});

test('the privacy page explains how to disconnect Spotify', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('link', { name: 'privacy policy and terms' }).click();
	await expect(page.getByRole('heading', { name: 'Privacy and terms' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Disconnect Spotify' })).toBeVisible();
});
