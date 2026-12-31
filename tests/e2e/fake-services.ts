/**
 * Stand-ins for Spotify and OpenAI. The browser tests go through the app's real login, search and
 * save code without needing an account, a bill or the network.
 *
 * Like the real Spotify, it checks the login proof (PKCE), stops accepting a refresh token once it
 * has sent a new one, refuses people the app's owner hasn't added, and answers 404 to endpoints
 * that no longer exist.
 */

import { createHash } from 'node:crypto';
import { createServer, type IncomingMessage } from 'node:http';
import {
	MOCK_MOOD_ANALYSIS,
	MOCK_RECENTLY_PLAYED,
	MOCK_TOP_ARTISTS,
	MOCK_TOP_TRACKS,
	MOCK_TRACKS,
	MOCK_USER_PROFILE
} from './fixtures/mock-data.ts';

export interface Settings {
	/** Whether the app's owner has added this person */
	invited: boolean;
	/** How long each access token lasts. The app renews any with under five minutes left. */
	tokenSeconds: number;
	/** Whether Spotify still accepts the login */
	revoked: boolean;
}

export interface RecordedRequest {
	method: string;
	path: string;
	body: any;
}

const DEFAULTS: Settings = { invited: true, tokenSeconds: 3600, revoked: false };

let settings = { ...DEFAULTS };
let requests: RecordedRequest[] = [];
let challenge = '';
let tokenNumber = 0;

function issueTokens() {
	tokenNumber++;
	return {
		access_token: `access-${tokenNumber}`,
		refresh_token: `refresh-${tokenNumber}`,
		token_type: 'Bearer',
		expires_in: settings.tokenSeconds
	};
}

function answerToken(form: URLSearchParams): [number, unknown] {
	if (form.get('grant_type') === 'authorization_code') {
		const proof = createHash('sha256')
			.update(form.get('code_verifier') ?? '')
			.digest('base64url');
		return proof === challenge ? [200, issueTokens()] : [400, { error: 'invalid_grant' }];
	}

	const isCurrent = form.get('refresh_token') === `refresh-${tokenNumber}`;
	return isCurrent && !settings.revoked ? [200, issueTokens()] : [400, { error: 'invalid_grant' }];
}

function answerSpotify(method: string, url: URL, token: string | undefined): [number, unknown] {
	if (token !== `Bearer access-${tokenNumber}` || settings.revoked) {
		return [401, { error: { status: 401, message: 'Invalid access token' } }];
	}
	if (!settings.invited) {
		return [403, { error: { status: 403, message: 'User not registered in the Dashboard' } }];
	}

	const endpoint = `${method} ${url.pathname.replace('/v1', '')}`;
	const playlist = { id: 'saved-playlist', name: 'Serene Reflections' };

	switch (endpoint) {
		case 'GET /me':
			return [200, MOCK_USER_PROFILE];
		case 'GET /me/top/artists':
			return [200, MOCK_TOP_ARTISTS];
		case 'GET /me/top/tracks':
			return [200, MOCK_TOP_TRACKS];
		case 'GET /me/player/recently-played':
			return [200, MOCK_RECENTLY_PLAYED];
		case 'GET /search': {
			const query = url.searchParams.get('q')?.toLowerCase() ?? '';
			const items = MOCK_TRACKS.filter((track) => query.includes(track.name.toLowerCase()));
			return [200, { tracks: { items } }];
		}
		case 'POST /me/playlists':
			return [
				201,
				{
					...playlist,
					uri: 'spotify:playlist:saved-playlist',
					external_urls: { spotify: 'https://open.spotify.com/playlist/saved-playlist' }
				}
			];
		case `POST /playlists/${playlist.id}/items`:
			return [201, { snapshot_id: 'snapshot' }];
		case `PUT /playlists/${playlist.id}/images`:
			return [202, undefined];
		default:
			return [404, { error: { status: 404, message: 'Service not found' } }];
	}
}

function answer(request: IncomingMessage, url: URL, body: string): [number, unknown] {
	switch (`${request.method} ${url.pathname}`) {
		case 'GET /test/requests':
			return [200, requests];
		case 'POST /test/reset':
			settings = { ...DEFAULTS, ...JSON.parse(body || '{}') };
			requests = [];
			return [200, settings];
		case 'POST /test/settings':
			Object.assign(settings, JSON.parse(body));
			return [200, settings];
		case 'POST /api/token':
			return answerToken(new URLSearchParams(body));
		case 'POST /openai/chat/completions': {
			const message = { role: 'assistant', content: JSON.stringify(MOCK_MOOD_ANALYSIS) };
			return [200, { choices: [{ index: 0, finish_reason: 'stop', message }] }];
		}
		default:
			return answerSpotify(request.method ?? '', url, request.headers.authorization);
	}
}

function parse(body: string): unknown {
	try {
		return JSON.parse(body);
	} catch {
		return body;
	}
}

createServer(async (request, response) => {
	const url = new URL(request.url ?? '/', 'http://localhost');
	const body = (await request.toArray()).join('');

	if (!url.pathname.startsWith('/test/')) {
		requests.push({ method: request.method ?? '', path: url.pathname, body: parse(body) });
	}

	// The login page. A real one asks for a password; this one says yes right away.
	if (url.pathname === '/authorize') {
		challenge = url.searchParams.get('code_challenge') ?? '';
		response.writeHead(302, { location: `${url.searchParams.get('redirect_uri')}?code=code` });
		response.end();
		return;
	}

	const [status, data] = answer(request, url, body);
	response.writeHead(status, { 'content-type': 'application/json' });
	response.end(data === undefined ? undefined : JSON.stringify(data));
}).listen(4174, '127.0.0.1');
