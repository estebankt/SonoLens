import { test, expect } from '@playwright/test';
import { MOCK_USER_PROFILE } from './fixtures/mock-data';
import { changeServices, logIn, requestsTo, resetServices } from './fixtures/services';

test.describe('Login', () => {
	test.beforeEach(async ({ request }) => {
		await resetServices(request);
	});

	test('should log in, stay logged in, and log out', async ({ page }) => {
		await logIn(page);
		await expect(page.getByText(MOCK_USER_PROFILE.display_name)).toBeVisible();

		await page.goto('/create');
		await expect(page).toHaveURL('/create');

		await page.goto('/dashboard');
		await page.getByRole('button', { name: 'Logout' }).click();
		await expect(page).toHaveURL('/');

		await page.goto('/create');
		await expect(page).toHaveURL('/');
	});

	test('should keep the login out of reach of scripts and readable text', async ({
		page,
		context
	}) => {
		await logIn(page);

		const cookies = await context.cookies();
		expect(cookies.map((cookie) => cookie.name)).toEqual(['sonolens_session']);
		expect(cookies[0].httpOnly).toBe(true);
		expect(cookies[0].value).not.toContain('access-');
		expect(cookies[0].value).not.toContain('refresh-');
	});

	test('should renew the login with the newest token Spotify sent', async ({ page, request }) => {
		// Tokens this short need renewing on every page
		await resetServices(request, { tokenSeconds: 60 });
		await logIn(page);

		await page.goto('/create');
		await expect(page).toHaveURL('/create');
		await page.goto('/dashboard');
		await expect(page.getByText(MOCK_USER_PROFILE.display_name)).toBeVisible();

		const renewals = (await requestsTo(request, '/api/token'))
			.map((entry) => new URLSearchParams(entry.body))
			.filter((form) => form.get('grant_type') === 'refresh_token')
			.map((form) => form.get('refresh_token'));

		expect(renewals.length).toBeGreaterThanOrEqual(3);
		expect(new Set(renewals).size).toBe(renewals.length);
	});

	test('should hand the player a token that still works', async ({ page, request }) => {
		await resetServices(request, { tokenSeconds: 60 });
		await logIn(page);

		const first = await (await page.request.get('/api/auth/check')).json();
		const second = await (await page.request.get('/api/auth/check')).json();

		expect(first.accessToken).toMatch(/^access-\d+$/);
		expect(second.accessToken).toMatch(/^access-\d+$/);
		expect(second.accessToken).not.toBe(first.accessToken);
	});

	test('should ask to log in again after access is removed on Spotify', async ({
		page,
		request
	}) => {
		await logIn(page);
		await changeServices(request, { revoked: true });

		await page.goto('/create');
		await expect(page).toHaveURL('/?error=session_expired');
		await expect(page.getByText('Your session has expired')).toBeVisible();
	});

	test('should explain when Spotify refuses someone who was not added', async ({
		page,
		request
	}) => {
		await resetServices(request, { invited: false });

		await page.goto('/auth/login');
		await expect(page).toHaveURL('/?error=not_invited');
		await expect(page.getByText('The demo works for everyone')).toBeVisible();
	});

	test('should leave the demo when logging in', async ({ page }) => {
		await page.goto('/demo');
		await expect(page).toHaveURL('/create');

		await logIn(page);
		await expect(page.getByText(MOCK_USER_PROFILE.email)).toBeVisible();
	});
});
