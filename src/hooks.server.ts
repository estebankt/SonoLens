import type { Handle, HandleServerError } from '@sveltejs/kit';

/**
 * Say which version answered, so a release can tell the new version from the old one
 */
export const handle: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);

	const version = event.platform?.env.VERSION?.id;
	if (version) response.headers.set('x-sonolens-version', version);

	return response;
};

export const handleError: HandleServerError = ({ error, event, status }) => {
	if (status === 404) return;
	console.error(`${event.request.method} ${event.url.pathname} failed:`, error);
};
