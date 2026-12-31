import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { clearSession, cookieOptions } from '$lib/server/session';

export const POST: RequestHandler = async (event) => {
	clearSession(event);
	event.cookies.delete('demo_mode', cookieOptions(event.url));

	// Redirect to home
	throw redirect(302, '/');
};
