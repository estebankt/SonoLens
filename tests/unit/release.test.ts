// @vitest-environment node
import { describe, it, expect, afterEach, vi } from 'vitest';
import { release, siteChecks, type Checks, type Cloudflare } from '../../scripts/release';

const OLD = 'old-version';
const NEW = 'new-version';

/** Records each change to who gets which version */
function fakeCloudflare(overrides: Partial<Cloudflare> = {}) {
	const splits: Record<string, number>[] = [];
	const cloudflare: Cloudflare = {
		live: () => OLD,
		upload: () => NEW,
		split: (shares) => void splits.push(shares),
		...overrides
	};
	return { cloudflare, splits };
}

const passingChecks: Checks = {
	untilReachable: async () => {},
	smokeTest: () => {},
	watchTraffic: async () => {},
	untilEveryoneHas: async () => {}
};

const fail = () => {
	throw new Error('something broke');
};

describe('release', () => {
	const log = vi.fn();

	it('should move visitors over in steps', async () => {
		const { cloudflare, splits } = fakeCloudflare();
		await release(cloudflare, passingChecks, log);

		expect(splits).toEqual([{ [NEW]: 0, [OLD]: 100 }, { [NEW]: 10, [OLD]: 90 }, { [NEW]: 100 }]);
	});

	it.each([
		['it never answers', 'untilReachable', 0],
		['a smoke test fails', 'smokeTest', 0],
		['visitors get errors', 'watchTraffic', 10],
		['some visitors keep the old version', 'untilEveryoneHas', 100]
	] as const)('should put the old version back when %s', async (_, check, reached) => {
		const { cloudflare, splits } = fakeCloudflare();

		await expect(release(cloudflare, { ...passingChecks, [check]: fail }, log)).rejects.toThrow(
			'something broke'
		);

		expect(Math.max(...splits.map((shares) => shares[NEW] ?? 0))).toBe(reached);
		expect(splits.at(-1)).toEqual({ [OLD]: 100 });
	});

	it('should put the old version back when Cloudflare refuses a step', async () => {
		const { cloudflare, splits } = fakeCloudflare({
			split: (shares) => {
				if (shares[NEW] === 10) fail();
				splits.push(shares);
			}
		});

		await expect(release(cloudflare, passingChecks, log)).rejects.toThrow('something broke');
		expect(splits.at(-1)).toEqual({ [OLD]: 100 });
	});

	it('should say what to do when the rollback fails too', async () => {
		const { cloudflare } = fakeCloudflare({
			split: (shares) => {
				if (shares[OLD] === 100 && !(NEW in shares)) throw new Error('Cloudflare is down');
			}
		});

		await expect(release(cloudflare, { ...passingChecks, smokeTest: fail }, log)).rejects.toThrow(
			'something broke'
		);
		expect(log).toHaveBeenLastCalledWith(expect.stringContaining(`npx wrangler rollback ${OLD}`));
	});

	it('should change nothing when the upload fails', async () => {
		const { cloudflare, splits } = fakeCloudflare({ upload: fail });

		await expect(release(cloudflare, passingChecks, log)).rejects.toThrow('something broke');
		expect(splits).toEqual([]);
	});
});

describe('siteChecks', () => {
	const checks = siteChecks('https://sonolens.test', () => {}, 0);

	/** Stands in for the site. `answer` decides who answers each visit, and how. */
	function site(answer: (visit: number, asksFor: string | null) => [string, number?]) {
		let visits = 0;
		return vi.spyOn(globalThis, 'fetch').mockImplementation(async (_, init) => {
			const asksFor = new Headers(init?.headers).get('Cloudflare-Workers-Version-Overrides');
			const [version, status = 200] = answer(visits++, asksFor);
			return new Response('', { status, headers: { 'x-sonolens-version': version } });
		});
	}

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('should wait for the change to reach every server', async () => {
		const visits = site((visit, asksFor) => [
			asksFor === `sonolens="${NEW}"` && visit > 4 && visit !== 9 ? NEW : OLD
		]);
		await checks.untilReachable(NEW);

		expect(visits).toHaveBeenCalledTimes(20); // 10 in a row, after the last old answer
	});

	it('should give up on a version that never answers', async () => {
		site(() => [OLD]);
		await expect(checks.untilReachable(NEW)).rejects.toThrow('another version');
	});

	it('should check that ordinary visitors have the new version', async () => {
		site((_, asksFor) => [asksFor ? NEW : OLD]);
		await expect(checks.untilEveryoneHas(NEW)).rejects.toThrow('another version');
	});

	it('should accept a tenth of the traffic without errors', async () => {
		site((visit) => [visit % 10 === 0 ? NEW : OLD]);
		await expect(checks.watchTraffic(NEW)).resolves.toBeUndefined();
	});

	it('should notice errors that only some visitors get', async () => {
		site((visit) => (visit % 10 === 0 ? [NEW, 500] : [OLD]));
		await expect(checks.watchTraffic(NEW)).rejects.toThrow('new-version answered with a 500');
	});

	it('should notice when the new version gets no traffic', async () => {
		site(() => [OLD]);
		await expect(checks.watchTraffic(NEW)).rejects.toThrow('none of the traffic');
	});
});
