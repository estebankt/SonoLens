import type { PageServerLoad } from './$types';
import { getUserProfile, getTopArtists, getTopTracks, getRecentlyPlayed } from '$lib/spotify';
import { redirectOnSpotifyError, requireAccessToken } from '$lib/server/session';
import { DEMO_USER, DEMO_TOP_ARTISTS, DEMO_TOP_TRACKS, DEMO_RECENTLY_PLAYED } from '$lib/demo-data';

export const load: PageServerLoad = async (event) => {
	// Demo mode: return mock data without requiring Spotify auth
	if (event.cookies.get('demo_mode') === 'true') {
		return {
			user: DEMO_USER,
			topArtists: DEMO_TOP_ARTISTS,
			topTracks: DEMO_TOP_TRACKS,
			recentlyPlayed: DEMO_RECENTLY_PLAYED
		};
	}

	const accessToken = await requireAccessToken(event);

	try {
		// Fetch user profile, top artists, top tracks, and recently played from Spotify
		const [user, topArtists, topTracks, recentlyPlayed] = await Promise.all([
			getUserProfile(accessToken),
			getTopArtists(accessToken, 'medium_term', 4),
			getTopTracks(accessToken, 'medium_term', 4),
			getRecentlyPlayed(accessToken, 4)
		]);

		return {
			user,
			topArtists: topArtists.items,
			topTracks: topTracks.items,
			recentlyPlayed: recentlyPlayed.items
		};
	} catch (err) {
		console.error('Failed to load the dashboard:', err);
		redirectOnSpotifyError(event, err);
	}
};
