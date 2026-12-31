import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createPlaylist, addTracksToPlaylist, uploadPlaylistCover } from '$lib/spotify';
import { getAccessToken } from '$lib/server/session';

export const POST: RequestHandler = async (event) => {
	const { request, cookies } = event;

	try {
		// Demo mode: return a mock saved playlist
		const isDemoMode = cookies.get('demo_mode') === 'true';
		if (isDemoMode) {
			const body = await request.json();
			return json({
				success: true,
				playlist: {
					id: 'demo-playlist',
					name: body.title,
					url: 'https://open.spotify.com',
					uri: 'spotify:playlist:demo'
				}
			});
		}

		// Check if user is authenticated
		const accessToken = await getAccessToken(event);
		if (!accessToken) {
			return json(
				{
					success: false,
					error: 'Unauthorized: Please log in to save playlists'
				},
				{ status: 401 }
			);
		}

		// Parse request body
		const body = await request.json();
		const { title, description, track_uris, is_public, cover_image } = body;

		if (!title || !track_uris || !Array.isArray(track_uris) || track_uris.length === 0) {
			return json(
				{
					success: false,
					error: 'Missing required fields: title and track_uris'
				},
				{ status: 400 }
			);
		}

		// Create the playlist
		const playlist = await createPlaylist(accessToken, title, {
			description: description || 'Created with SonoLens - AI-powered playlist from image analysis',
			public: is_public ?? true
		});

		// Add tracks to the playlist
		await addTracksToPlaylist(accessToken, playlist.id, track_uris);

		// Upload cover image if provided
		if (cover_image) {
			try {
				await uploadPlaylistCover(accessToken, playlist.id, cover_image);
			} catch (imageError) {
				// Don't fail the entire request if image upload fails
				console.warn('Playlist saved without its cover image:', imageError);
			}
		}

		return json({
			success: true,
			playlist: {
				id: playlist.id,
				name: playlist.name,
				url: playlist.external_urls.spotify,
				uri: playlist.uri
			}
		});
	} catch (error) {
		console.error('Error creating playlist:', error);

		return json(
			{
				success: false,
				error: error instanceof Error ? error.message : 'Failed to create playlist'
			},
			{ status: 500 }
		);
	}
};
