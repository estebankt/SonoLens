import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAccessToken } from '$lib/server/session';

export const GET: RequestHandler = async (event) => {
	if (event.cookies.get('demo_mode') === 'true') {
		return json({ authenticated: true, isDemo: true });
	}

	const accessToken = await getAccessToken(event);
	if (!accessToken) {
		return json({ authenticated: false }, { status: 401 });
	}

	// Spotify's web player runs in the browser, so the token has to be handed to it there
	return json({ authenticated: true, accessToken }, { headers: { 'cache-control': 'no-store' } });
};
