import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { cookieOptions } from '$lib/server/session';

export const GET: RequestHandler = async ({ cookies, url }) => {
	cookies.set('demo_mode', 'true', {
		...cookieOptions(url),
		maxAge: 60 * 60 * 2 // 2 hours
	});
	throw redirect(302, '/create');
};
