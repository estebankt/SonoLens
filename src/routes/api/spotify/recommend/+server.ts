import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { searchTrackFull, processBatches } from '$lib/spotify';
import { getAccessToken } from '$lib/server/session';
import type {
	GeneratePlaylistRequest,
	GeneratePlaylistResponse,
	SpotifyTrack
} from '$lib/types/phase2';
import { DEMO_TRACKS } from '$lib/demo-data';

export const POST: RequestHandler = async (event) => {
	const { request, cookies } = event;

	try {
		// Demo mode: return curated mock tracks
		const isDemoMode = cookies.get('demo_mode') === 'true';
		if (isDemoMode) {
			return json({ success: true, tracks: DEMO_TRACKS } satisfies GeneratePlaylistResponse);
		}

		// Check if user is authenticated
		const accessToken = await getAccessToken(event);
		if (!accessToken) {
			return json(
				{
					success: false,
					error: 'Unauthorized: Please log in to use this feature'
				} satisfies GeneratePlaylistResponse,
				{ status: 401 }
			);
		}

		// Parse request body
		const body = (await request.json()) as GeneratePlaylistRequest;

		if (!body.mood_analysis) {
			return json(
				{
					success: false,
					error: 'Missing required field: mood_analysis'
				} satisfies GeneratePlaylistResponse,
				{ status: 400 }
			);
		}

		// Get track suggestions from AI
		const suggestedTracks = body.mood_analysis.seed_tracks || [];

		if (suggestedTracks.length === 0) {
			return json(
				{
					success: false,
					error: 'AI did not suggest any tracks. Please try again.'
				} satisfies GeneratePlaylistResponse,
				{ status: 400 }
			);
		}

		// Configuration: Process tracks in parallel batches of 5 for optimal performance
		const BATCH_SIZE = 5;
		const limit = body.limit || 20;

		// Limit track list to requested number before searching
		const tracksToSearch = suggestedTracks.slice(0, limit);

		// Search for tracks in parallel batches (much faster than sequential)
		const tracks = await processBatches(tracksToSearch, BATCH_SIZE, (trackName) =>
			searchTrackFull(accessToken, trackName)
		);

		// Filter out null results (tracks not found) and extract valid tracks
		const foundTracks = tracks.filter((track): track is SpotifyTrack => track !== null);
		console.log(
			`Found ${foundTracks.length} of ${tracksToSearch.length} suggested tracks on Spotify`
		);

		if (foundTracks.length === 0) {
			return json(
				{
					success: false,
					error: 'Could not find any of the suggested tracks on Spotify.'
				} satisfies GeneratePlaylistResponse,
				{ status: 404 }
			);
		}

		return json({
			success: true,
			tracks: foundTracks
		} satisfies GeneratePlaylistResponse);
	} catch (error) {
		console.error('Error in recommend endpoint:', error);

		return json(
			{
				success: false,
				error:
					error instanceof Error
						? error.message
						: 'An unexpected error occurred while generating recommendations'
			} satisfies GeneratePlaylistResponse,
			{ status: 500 }
		);
	}
};
