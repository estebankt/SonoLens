import { env } from '$env/dynamic/private';
import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { generateCodeVerifier, generateCodeChallenge, getAuthorizationUrl } from '$lib/spotify';
import { spotifyRedirectUri } from '$lib/server/config';
import { cookieOptions } from '$lib/server/session';

export const GET: RequestHandler = async ({ cookies, url }) => {
	// Pull request previews run without a Spotify app
	if (!env.SPOTIFY_CLIENT_ID) {
		throw redirect(302, '/?error=login_unavailable');
	}

	// Generate PKCE parameters
	const codeVerifier = generateCodeVerifier();
	const codeChallenge = await generateCodeChallenge(codeVerifier);

	// Store code_verifier in a secure cookie
	cookies.set('spotify_code_verifier', codeVerifier, {
		...cookieOptions(url),
		maxAge: 60 * 10 // 10 minutes
	});

	// Build authorization URL with required scopes and redirect
	const authUrl = getAuthorizationUrl(
		env.SPOTIFY_CLIENT_ID,
		spotifyRedirectUri(url),
		codeChallenge,
		[
			'user-read-email',
			'user-read-private',
			'user-top-read',
			'user-read-recently-played',
			'playlist-modify-public',
			'playlist-modify-private',
			'streaming', // Required for Web Playback SDK
			'user-modify-playback-state', // Required for playback controls (volume, seek, etc.)
			'user-read-playback-state', // Required to read current playback state
			'ugc-image-upload' // Required for uploading playlist cover images
		]
	);

	throw redirect(302, authUrl);
};
