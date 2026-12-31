// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const env = vi.hoisted(() => ({}) as Record<string, string>);
vi.mock('$env/dynamic/private', () => ({ env }));

import { GET as login } from '../../../src/routes/auth/login/+server';
import { GET as callback } from '../../../src/routes/auth/callback/+server';
import { createMockCookies } from '../helpers/sveltekit-mocks';

const SITE = 'https://sonolens.test';

/** Run a route that ends in a redirect, and return where it leads */
async function follow(handler: (event: any) => unknown, path: string, cookies = {}) {
	const jar = createMockCookies(cookies);
	try {
		await handler({ url: new URL(path, SITE), cookies: jar });
	} catch (redirect: any) {
		if (!redirect.location) throw redirect;
		return { location: new URL(redirect.location, SITE), cookies: jar };
	}
	throw new Error('Expected a redirect');
}

/** Answers for the token exchange and then for the first request with that token */
function spotifyAnswers(tokenStatus: number, profileStatus = 200) {
	const tokens = { access_token: 'access', refresh_token: 'refresh', expires_in: 3600 };
	return vi
		.spyOn(globalThis, 'fetch')
		.mockResolvedValueOnce(Response.json(tokens, { status: tokenStatus }))
		.mockResolvedValueOnce(Response.json({ id: 'someone' }, { status: profileStatus }));
}

describe('Login flow', () => {
	beforeEach(() => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		env.SPOTIFY_CLIENT_ID = 'client-id';
		env.SESSION_SECRET = 'a secret that is long enough to use here';
		delete env.SPOTIFY_REDIRECT_URI;
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	describe('/auth/login', () => {
		it('should send the visitor to Spotify and back to the same site', async () => {
			const { location, cookies } = await follow(login, '/auth/login');

			expect(location.origin + location.pathname).toBe('https://accounts.spotify.com/authorize');
			expect(location.searchParams.get('client_id')).toBe('client-id');
			expect(location.searchParams.get('redirect_uri')).toBe(`${SITE}/auth/callback`);
			expect(location.searchParams.get('code_challenge_method')).toBe('S256');
			expect(cookies.get('spotify_code_verifier')).toHaveLength(128);
		});

		it('should allow another address to come back to', async () => {
			env.SPOTIFY_REDIRECT_URI = 'https://elsewhere.test/auth/callback';
			const { location } = await follow(login, '/auth/login');

			expect(location.searchParams.get('redirect_uri')).toBe(env.SPOTIFY_REDIRECT_URI);
		});

		it('should explain itself on a copy of the site without a Spotify app', async () => {
			delete env.SPOTIFY_CLIENT_ID;
			const { location } = await follow(login, '/auth/login');

			expect(location.search).toBe('?error=login_unavailable');
		});
	});

	describe('/auth/callback', () => {
		const verifier = { spotify_code_verifier: 'verifier' };

		it('should log the visitor in and take them out of the demo', async () => {
			spotifyAnswers(200);
			const { location, cookies } = await follow(callback, '/auth/callback?code=code', {
				...verifier,
				demo_mode: 'true'
			});

			expect(location.pathname).toBe('/dashboard');
			expect(cookies.get('sonolens_session')).toBeTruthy();
			expect(cookies.get('demo_mode')).toBeUndefined();
			expect(cookies.get('spotify_code_verifier')).toBeUndefined();
		});

		it.each([
			['Spotify says no', '?error=access_denied', verifier, 'access_denied'],
			['there is no code', '', verifier, 'no_code'],
			['the login took too long', '?code=code', {}, 'no_verifier']
		])('should explain when %s', async (_, query, cookies, error) => {
			const { location } = await follow(callback, `/auth/callback${query}`, cookies);
			expect(location.search).toBe(`?error=${error}`);
		});

		it('should explain when the code is not accepted', async () => {
			spotifyAnswers(400);
			const { location, cookies } = await follow(callback, '/auth/callback?code=code', verifier);

			expect(location.search).toBe('?error=token_exchange_failed');
			expect(cookies.get('sonolens_session')).toBeUndefined();
		});

		it('should not log in someone the owner has not added on Spotify', async () => {
			spotifyAnswers(200, 403);
			const { location, cookies } = await follow(callback, '/auth/callback?code=code', verifier);

			expect(location.search).toBe('?error=not_invited');
			expect(cookies.get('sonolens_session')).toBeUndefined();
		});
	});
});
