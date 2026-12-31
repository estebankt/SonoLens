import type { PageServerLoad } from './$types';
import { getUserProfile } from '$lib/spotify';
import { redirectOnSpotifyError, requireAccessToken } from '$lib/server/session';
import { DEMO_USER } from '$lib/demo-data';

export const load: PageServerLoad = async (event) => {
	// Demo mode: skip all Spotify auth
	if (event.cookies.get('demo_mode') === 'true') {
		return { user: DEMO_USER, isDemo: true };
	}

	const accessToken = await requireAccessToken(event);

	// Fetch the profile to find out now, not halfway through, if Spotify no longer accepts the login
	try {
		await getUserProfile(accessToken);
	} catch (err) {
		console.error('Failed to validate session:', err);
		redirectOnSpotifyError(event, err);
	}

	return { isDemo: false };
};
