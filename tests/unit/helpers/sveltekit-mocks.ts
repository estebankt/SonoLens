/**
 * SvelteKit-specific mocks for testing API endpoints
 */

import type { RequestEvent, Cookies } from '@sveltejs/kit';
import { vi } from 'vitest';

/**
 * Create a cookie jar for testing
 * @param values - Cookies the visitor already has
 */
export function createMockCookies(values: Record<string, string> = {}): Cookies {
	const jar = new Map(Object.entries(values));

	return {
		get: vi.fn((name: string) => jar.get(name)),
		set: vi.fn((name: string, value: string) => void jar.set(name, value)),
		delete: vi.fn((name: string) => void jar.delete(name)),
		serialize: vi.fn(),
		getAll: vi.fn(() => [...jar].map(([name, value]) => ({ name, value })))
	} as unknown as Cookies;
}

/**
 * Create a mock SvelteKit RequestEvent for testing API endpoints
 * @param overrides - Override default properties
 */
export function createMockRequestEvent(overrides: Partial<RequestEvent> = {}): RequestEvent {
	const defaultRequest = new Request('http://localhost:5173/api/test', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({})
	});

	return {
		request: overrides.request || defaultRequest,
		cookies: overrides.cookies || createMockCookies(),
		params: overrides.params || {},
		url: overrides.url || new URL('http://localhost:5173/api/test'),
		locals: overrides.locals || {},
		platform: overrides.platform,
		route: overrides.route || { id: '/api/test' },
		setHeaders: vi.fn(),
		getClientAddress: vi.fn(() => '127.0.0.1'),
		isDataRequest: false,
		isSubRequest: false,
		fetch: vi.fn()
	} as unknown as RequestEvent;
}

/**
 * Create a mock request with JSON body
 */
export function createMockRequestWithBody(url: string, method: string, body: any): Request {
	return new Request(url, {
		method,
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body)
	});
}
