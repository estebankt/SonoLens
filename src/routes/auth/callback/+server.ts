import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getTokensFromSpotify, getUserProfile } from '$lib/spotify';
import { required, spotifyRedirectUri } from '$lib/server/config';
import { cookieOptions, redirectOnSpotifyError, saveSession } from '$lib/server/session';

export const GET: RequestHandler = async (event) => {
	const { url, cookies } = event;
	const code = url.searchParams.get('code');
	const error = url.searchParams.get('error');

	// Handle authorization errors
	if (error) {
		console.error('Spotify authorization error:', error);
		throw redirect(302, '/?error=' + encodeURIComponent(error));
	}

	if (!code) {
		throw redirect(302, '/?error=no_code');
	}

	// Retrieve code_verifier from cookie
	const codeVerifier = cookies.get('spotify_code_verifier');

	if (!codeVerifier) {
		throw redirect(302, '/?error=no_verifier');
	}

	// The verifier works once
	cookies.delete('spotify_code_verifier', cookieOptions(url));

	let tokens;
	try {
		// Exchange code for tokens
		tokens = await getTokensFromSpotify(
			code,
			codeVerifier,
			required('SPOTIFY_CLIENT_ID'),
			spotifyRedirectUri(url)
		);
	} catch (err) {
		console.error('Token exchange failed:', err);
		throw redirect(302, '/?error=token_exchange_failed');
	}

	// Logging in works for anyone. Only a real request shows whether Spotify lets them use the app.
	try {
		await getUserProfile(tokens.access_token);
	} catch (err) {
		console.error('Spotify refused the first request after login:', err);
		redirectOnSpotifyError(event, err);
	}

	await saveSession(event, tokens);

	// Someone who tried the demo first should now get the real thing
	cookies.delete('demo_mode', cookieOptions(url));

	// Redirect to dashboard
	throw redirect(302, '/dashboard');
};
