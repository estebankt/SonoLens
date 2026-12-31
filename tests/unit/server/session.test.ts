// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const env = vi.hoisted(() => ({
	SPOTIFY_CLIENT_ID: 'client-id',
	SESSION_SECRET: 'a secret that is long enough to use here'
}));
vi.mock('$env/dynamic/private', () => ({ env }));
vi.mock('$app/environment', () => ({ dev: false }));

import {
	getAccessToken,
	redirectOnSpotifyError,
	requireAccessToken,
	saveSession
} from '$lib/server/session';
import { SpotifyError } from '$lib/spotify';
import { createMockCookies } from '../helpers/sveltekit-mocks';

const COOKIE = 'sonolens_session';
const HOUR = 3600;

function visitor(cookies: Record<string, string> = {}) {
	return { cookies: createMockCookies(cookies), url: new URL('https://sonolens.test/create') };
}

async function loggedInVisitor(expires_in = HOUR) {
	const event = visitor();
	await saveSession(event, { access_token: 'access-1', refresh_token: 'refresh-1', expires_in });
	return event;
}

function spotifyAnswers(status: number, body: object) {
	return vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(body, { status }));
}

function sentRefreshToken(fetchSpy: ReturnType<typeof spotifyAnswers>, call = 0) {
	return (fetchSpy.mock.calls[call][1]?.body as URLSearchParams).get('refresh_token');
}

describe('Session', () => {
	beforeEach(() => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
	});

	afterEach(() => {
		vi.restoreAllMocks();
		vi.useRealTimers();
		env.SESSION_SECRET = 'a secret that is long enough to use here';
	});

	describe('cookie', () => {
		it('should give back the access token it stored', async () => {
			const event = await loggedInVisitor();
			expect(await getAccessToken(event)).toBe('access-1');
		});

		it('should hide the tokens and keep scripts away', async () => {
			const event = await loggedInVisitor();
			const [, value, options] = vi.mocked(event.cookies.set).mock.calls[0];

			expect(value).not.toContain('access-1');
			expect(Buffer.from(value, 'base64url').toString()).not.toContain('refresh-1');
			expect(options).toMatchObject({ httpOnly: true, secure: true, sameSite: 'lax', path: '/' });
		});

		it('should stay under the 4 KB browsers allow, even with long tokens', async () => {
			const event = visitor();
			await saveSession(event, {
				access_token: 'a'.repeat(1000),
				refresh_token: 'r'.repeat(1000),
				expires_in: HOUR
			});

			expect(event.cookies.get(COOKIE)?.length).toBeLessThan(4000);
		});

		it('should encrypt the same login differently each time', async () => {
			const [first, second] = await Promise.all([loggedInVisitor(), loggedInVisitor()]);
			expect(first.cookies.get(COOKIE)).not.toBe(second.cookies.get(COOKIE));
		});

		it.each(['', 'made-up', 'made.up', '.', 'a.b.c', '%%%.%%%'])(
			'should ignore the made-up cookie "%s"',
			async (value) => {
				expect(await getAccessToken(visitor({ [COOKIE]: value }))).toBeNull();
			}
		);

		it('should ignore a cookie that was changed', async () => {
			const event = await loggedInVisitor();
			const [iv, sealed] = event.cookies.get(COOKIE)!.split('.');
			const changed = (sealed[0] === 'A' ? 'B' : 'A') + sealed.slice(1);

			expect(await getAccessToken(visitor({ [COOKIE]: `${iv}.${changed}` }))).toBeNull();
		});

		it('should ignore a cookie encrypted with another secret', async () => {
			const event = await loggedInVisitor();
			env.SESSION_SECRET = 'a different secret, also long enough to use';

			expect(await getAccessToken(event)).toBeNull();
		});

		it.each(['', 'too short'])('should refuse to run with the secret "%s"', async (secret) => {
			env.SESSION_SECRET = secret;
			await expect(loggedInVisitor()).rejects.toThrow('SESSION_SECRET');
		});
	});

	describe('renewal', () => {
		it('should leave Spotify alone while the token is fresh', async () => {
			const event = await loggedInVisitor();
			const fetchSpy = spotifyAnswers(200, {});

			await getAccessToken(event);
			expect(fetchSpy).not.toHaveBeenCalled();
		});

		it('should renew shortly before the token runs out', async () => {
			vi.useFakeTimers();
			const event = await loggedInVisitor();
			const fetchSpy = spotifyAnswers(200, { access_token: 'access-2', expires_in: HOUR });

			vi.advanceTimersByTime(54 * 60 * 1000);
			expect(await getAccessToken(event)).toBe('access-1');

			vi.advanceTimersByTime(2 * 60 * 1000);
			expect(await getAccessToken(event)).toBe('access-2');
			expect(fetchSpy).toHaveBeenCalledTimes(1);
		});

		it('should switch to the new refresh token when Spotify sends one', async () => {
			const event = await loggedInVisitor(0);
			const fetchSpy = spotifyAnswers(200, {
				access_token: 'access-2',
				refresh_token: 'refresh-2',
				expires_in: 0
			});

			await getAccessToken(event);
			fetchSpy.mockResolvedValue(Response.json({ access_token: 'access-3', expires_in: HOUR }));
			await getAccessToken(event);

			expect(sentRefreshToken(fetchSpy, 0)).toBe('refresh-1');
			expect(sentRefreshToken(fetchSpy, 1)).toBe('refresh-2');
		});

		it('should keep the refresh token when Spotify does not send a new one', async () => {
			const event = await loggedInVisitor(0);
			const fetchSpy = spotifyAnswers(200, { access_token: 'access-2', expires_in: 0 });

			await getAccessToken(event);
			fetchSpy.mockResolvedValue(Response.json({ access_token: 'access-3', expires_in: HOUR }));
			await getAccessToken(event);

			expect(sentRefreshToken(fetchSpy, 1)).toBe('refresh-1');
		});

		it('should keep using a token that still works when renewing fails', async () => {
			const event = await loggedInVisitor(60);
			spotifyAnswers(400, { error: 'invalid_grant' });

			expect(await getAccessToken(event)).toBe('access-1');
		});

		it('should not throw the login away when renewing fails', async () => {
			const event = await loggedInVisitor(0);
			spotifyAnswers(400, { error: 'invalid_grant' });

			expect(await getAccessToken(event)).toBeNull();
			expect(event.cookies.delete).not.toHaveBeenCalled();
		});
	});

	describe('pages that need a login', () => {
		it('should send someone who never logged in to the landing page', async () => {
			await expect(requireAccessToken(visitor())).rejects.toMatchObject({
				status: 302,
				location: '/'
			});
		});

		it('should say so when a login no longer works', async () => {
			const event = visitor({ [COOKIE]: 'made.up' });

			await expect(requireAccessToken(event)).rejects.toMatchObject({
				location: '/?error=session_expired'
			});
		});

		it('should leave the cookie alone, because another tab may have just renewed it', async () => {
			const event = await loggedInVisitor(-1);
			const cookie = event.cookies.get(COOKIE);
			spotifyAnswers(400, { error: 'invalid_grant' });

			await expect(requireAccessToken(event)).rejects.toMatchObject({
				location: '/?error=session_expired'
			});
			expect(event.cookies.get(COOKIE)).toBe(cookie);
		});

		it.each([
			[401, '/?error=session_expired', false],
			[403, '/?error=not_invited', false],
			[500, '/?error=profile_fetch_failed', true]
		])('should handle a %i from Spotify', async (status, location, staysLoggedIn) => {
			const event = await loggedInVisitor();

			expect(() => redirectOnSpotifyError(event, new SpotifyError('no', status))).toThrow(
				expect.objectContaining({ location })
			);
			expect(event.cookies.get(COOKIE) !== undefined).toBe(staysLoggedIn);
		});
	});
});
