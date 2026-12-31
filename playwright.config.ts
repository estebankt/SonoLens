import { defineConfig, devices } from '@playwright/test';

/**
 * There are two sets of browser tests:
 *
 * - e2e runs the built app on the Workers runtime, with stand-ins for Spotify and OpenAI
 * - smoke only needs a running site. Set PLAYWRIGHT_TEST_BASE_URL to check a preview or production.
 */
const remoteUrl = process.env.PLAYWRIGHT_TEST_BASE_URL;
const localUrl = 'http://127.0.0.1:4173';
const fakeServices = 'http://127.0.0.1:4174';

export default defineConfig({
	testDir: './tests',

	// The stand-ins remember what they were asked, so tests take turns
	fullyParallel: false,
	workers: 1,

	// Fail CI if test.only() is accidentally left in
	forbidOnly: !!process.env.CI,

	// Retry failed tests in CI to handle flakiness
	retries: process.env.CI ? 2 : 0,

	// Reporter configuration
	reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : 'list',

	use: {
		...devices['Desktop Chrome'],
		baseURL: remoteUrl || localUrl,

		// Trace on first retry for debugging
		trace: 'on-first-retry',

		// Screenshots and videos on failure
		screenshot: 'only-on-failure',
		video: 'retain-on-failure',

		// Timeouts
		actionTimeout: 10000,
		navigationTimeout: 30000
	},

	projects: [
		{ name: 'e2e', testMatch: 'e2e/**/*.spec.ts' },
		{ name: 'smoke', testMatch: 'smoke/**/*.spec.ts' }
	],

	webServer: remoteUrl
		? undefined
		: [
				{
					command: 'node tests/e2e/fake-services.ts',
					url: `${fakeServices}/test/requests`
				},
				{
					// CI tests the build it's about to release. Everywhere else, build first.
					command: [
						process.env.CI ? '' : 'npm run build &&',
						'npm run preview -- --env-file tests/e2e/worker.env',
						`--var SPOTIFY_ACCOUNTS_URL:${fakeServices}`,
						`--var SPOTIFY_API_URL:${fakeServices}/v1`,
						`--var OPENAI_BASE_URL:${fakeServices}/openai`
					].join(' '),
					url: localUrl,
					timeout: 120000
				}
			]
});
