import { test, expect } from '@playwright/test';
import { requestsTo, resetServices } from './fixtures/services';

test.describe('Protected Routes', () => {
	for (const path of ['/create', '/dashboard']) {
		test(`should redirect unauthenticated user from ${path} to home`, async ({ page }) => {
			await page.goto(path);

			await expect(page).toHaveURL('/');
			await expect(page.getByRole('heading', { name: 'SonoLens' })).toBeVisible();
			await expect(page.getByRole('link', { name: 'Login with Spotify' })).toBeVisible();
		});
	}

	test('should refuse a made-up login', async ({ page, context, request, baseURL }) => {
		await resetServices(request);
		await context.addCookies([
			{ name: 'sonolens_session', value: 'made.up', url: baseURL },
			{ name: 'spotify_access_token', value: 'made-up', url: baseURL }
		]);

		await page.goto('/create');
		await expect(page).toHaveURL('/?error=session_expired');

		// The check that matters most: nobody can spend money on OpenAI without logging in
		await context.addCookies([{ name: 'sonolens_session', value: 'made.up', url: baseURL }]);
		const response = await page.request.post('/api/analyze-image', {
			data: { image: 'aGk=', image_type: 'image/jpeg' }
		});
		expect(response.status()).toBe(401);
		expect(await requestsTo(request, '/openai/chat/completions')).toEqual([]);
	});
});
