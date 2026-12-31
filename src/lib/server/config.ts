import { env } from '$env/dynamic/private';

/**
 * Reads a setting the app can't work without
 */
export function required(name: string): string {
	const value = env[name];
	if (!value) {
		throw new Error(`${name} is not set`);
	}
	return value;
}

/**
 * Where Spotify sends people after they log in. Every address used here has to be listed in the
 * app's settings on the Spotify dashboard.
 */
export function spotifyRedirectUri(url: URL): string {
	return env.SPOTIFY_REDIRECT_URI || `${url.origin}/auth/callback`;
}
