import { describe, it, expect, beforeEach, vi } from 'vitest';
import { GET } from '../../../../src/routes/api/auth/check/+server';
import {
	createMockRequestEvent,
	createMockCookies
} from '../../../../tests/unit/helpers/sveltekit-mocks';

vi.mock('$lib/server/session', () => ({
	getAccessToken: vi.fn()
}));

import { getAccessToken } from '$lib/server/session';

describe('API: /api/auth/check', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	describe('GET', () => {
		it('should give the player a token when logged in', async () => {
			vi.mocked(getAccessToken).mockResolvedValue('mock-access-token');

			const response = await GET(createMockRequestEvent() as any);

			expect(response.status).toBe(200);
			expect(await response.json()).toEqual({
				authenticated: true,
				accessToken: 'mock-access-token'
			});
		});

		it('should tell browsers and proxies not to store the token', async () => {
			vi.mocked(getAccessToken).mockResolvedValue('mock-access-token');

			const response = await GET(createMockRequestEvent() as any);

			expect(response.headers.get('cache-control')).toBe('no-store');
		});

		it('should return authenticated: false with 401 status when logged out', async () => {
			vi.mocked(getAccessToken).mockResolvedValue(null);

			const response = await GET(createMockRequestEvent() as any);

			expect(response.status).toBe(401);
			expect(await response.json()).toEqual({ authenticated: false });
		});

		it('should say so in the demo, without a token', async () => {
			const cookies = createMockCookies({ demo_mode: 'true' });

			const response = await GET(createMockRequestEvent({ cookies }) as any);

			expect(await response.json()).toEqual({ authenticated: true, isDemo: true });
			expect(getAccessToken).not.toHaveBeenCalled();
		});
	});
});
