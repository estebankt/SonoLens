/**
 * The visitor's Spotify login, kept in one encrypted cookie.
 *
 * Only a login that went through our own /auth/callback produces a cookie that decrypts, so
 * nobody can make one up to reach the endpoints that cost money.
 */

import { dev } from '$app/environment';
import { env } from '$env/dynamic/private';
import { redirect, type RequestEvent } from '@sveltejs/kit';
import { refreshToken, SpotifyError } from '$lib/spotify';
import { required } from './config';

const COOKIE = 'sonolens_session';
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

// Renewing early means a failed renewal still leaves a token that works
const RENEW_EARLY_MS = 5 * 60 * 1000;

type SessionEvent = Pick<RequestEvent, 'cookies' | 'url'>;

interface Session {
	accessToken: string;
	refreshToken: string;
	expiresAt: number;
}

interface SpotifyTokens {
	access_token: string;
	refresh_token: string;
	expires_in: number;
}

/**
 * Settings shared by every cookie the server sets
 */
export function cookieOptions(url: URL) {
	return {
		path: '/',
		httpOnly: true,
		secure: url.protocol === 'https:',
		sameSite: 'lax'
	} as const;
}

/**
 * Store a new or renewed login
 */
export async function saveSession(event: SessionEvent, tokens: SpotifyTokens): Promise<void> {
	const value = await encrypt({
		accessToken: tokens.access_token,
		refreshToken: tokens.refresh_token,
		expiresAt: Date.now() + tokens.expires_in * 1000
	});

	event.cookies.set(COOKIE, value, { ...cookieOptions(event.url), maxAge: MAX_AGE_SECONDS });
}

/**
 * Log the visitor out. The cookie is the only place their tokens are kept.
 */
export function clearSession(event: SessionEvent): void {
	event.cookies.delete(COOKIE, cookieOptions(event.url));
}

/**
 * Get a working access token, renewing it when needed. Returns null when nobody is logged in.
 *
 * A failed renewal leaves the cookie alone: another request may have renewed it a moment ago,
 * and clearing it here would throw that login away.
 */
export async function getAccessToken(event: SessionEvent): Promise<string | null> {
	const cookie = event.cookies.get(COOKIE);
	const session = cookie ? await decrypt(cookie) : null;
	if (!session) return null;

	const timeLeft = session.expiresAt - Date.now();
	if (timeLeft > RENEW_EARLY_MS) return session.accessToken;

	try {
		const tokens = await refreshToken(session.refreshToken, required('SPOTIFY_CLIENT_ID'));
		await saveSession(event, {
			...tokens,
			// Spotify retires the old refresh token whenever it sends a new one
			refresh_token: tokens.refresh_token ?? session.refreshToken
		});
		return tokens.access_token;
	} catch (error) {
		console.error('Spotify login renewal failed:', error);
		return timeLeft > 0 ? session.accessToken : null;
	}
}

/**
 * For pages that need a login: get an access token, or go back to the landing page
 */
export async function requireAccessToken(event: SessionEvent): Promise<string> {
	const accessToken = await getAccessToken(event);
	if (accessToken) return accessToken;

	redirect(302, event.cookies.get(COOKIE) ? '/?error=session_expired' : '/');
}

/**
 * For pages whose first Spotify request failed: go back to the landing page and say why
 */
export function redirectOnSpotifyError(event: SessionEvent, error: unknown): never {
	const status = error instanceof SpotifyError ? error.status : undefined;

	if (status === 401) {
		clearSession(event);
		redirect(302, '/?error=session_expired');
	}

	// Anyone can log in, but Spotify refuses requests for people the app's owner hasn't added
	if (status === 403) {
		clearSession(event);
		redirect(302, '/?error=not_invited');
	}

	redirect(302, '/?error=profile_fetch_failed');
}

async function encryptionKey(): Promise<CryptoKey> {
	const secret = env.SESSION_SECRET || (dev ? 'only for local development, not a secret' : '');
	if (secret.length < 32) {
		throw new Error('SESSION_SECRET must be set to at least 32 characters');
	}

	const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
	return crypto.subtle.importKey('raw', hash, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

async function encrypt(session: Session): Promise<string> {
	const key = await encryptionKey();
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const text = new TextEncoder().encode(JSON.stringify(session));
	const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, text);

	return `${toBase64Url(iv)}.${toBase64Url(new Uint8Array(sealed))}`;
}

async function decrypt(value: string): Promise<Session | null> {
	const key = await encryptionKey();
	try {
		const [iv, sealed] = value.split('.').map(fromBase64Url);
		const text = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, sealed);
		return JSON.parse(new TextDecoder().decode(text)) as Session;
	} catch {
		return null; // Made up, tampered with, or encrypted with an old secret
	}
}

function toBase64Url(bytes: Uint8Array): string {
	return btoa(String.fromCharCode(...bytes))
		.replace(/=/g, '')
		.replace(/\+/g, '-')
		.replace(/\//g, '_');
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
	const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
	return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}
