import { expect, type APIRequestContext, type Page } from '@playwright/test';
import type { RecordedRequest, Settings } from '../fake-services.ts';

const FAKE_SERVICES = 'http://127.0.0.1:4174';

/** Forget earlier requests and set how the stand-ins behave */
export async function resetServices(request: APIRequestContext, settings: Partial<Settings> = {}) {
	await request.post(`${FAKE_SERVICES}/test/reset`, { data: settings });
}

/** Change how the stand-ins behave halfway through a test */
export async function changeServices(request: APIRequestContext, settings: Partial<Settings>) {
	await request.post(`${FAKE_SERVICES}/test/settings`, { data: settings });
}

/** What the app asked Spotify or OpenAI for, at one address */
export async function requestsTo(
	request: APIRequestContext,
	path: string
): Promise<RecordedRequest[]> {
	const response = await request.get(`${FAKE_SERVICES}/test/requests`);
	const all: RecordedRequest[] = await response.json();
	return all.filter((entry) => entry.path === path);
}

/** Log in the way a visitor does */
export async function logIn(page: Page) {
	await page.goto('/');
	await page.getByRole('link', { name: 'Login with Spotify' }).click();
	await expect(page).toHaveURL('/dashboard');
}
