/**
 * Releases the build to Cloudflare in steps. If one fails, everyone goes back to the version that
 * was live before.
 *
 *   0%    The new version is uploaded, but only answers requests that ask for it. The smoke tests do.
 *   10%   A few visitors get it, while ordinary requests are checked for errors.
 *   100%  Everyone gets it.
 *
 * Run it with: node scripts/release.ts
 * It needs SITE_URL, CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID.
 */

import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface Cloudflare {
	/** Upload the build without sending anyone to it. Returns the new version's ID. */
	upload(): string;
	/** The ID of the version that most visitors get now */
	live(): string;
	/** Set each version's share of the traffic, in percent */
	split(shares: Record<string, number>, reason: string): void;
}

export interface Checks {
	/** Wait until the new version answers requests that ask for it */
	untilReachable(version: string): Promise<void>;
	/** Run the smoke tests against the new version */
	smokeTest(version: string): void;
	/** Send ordinary requests for a while. Fails on an error, or if the new version gets none. */
	watchTraffic(version: string): Promise<void>;
	/** Wait until ordinary requests only get the new version */
	untilEveryoneHas(version: string): Promise<void>;
}

export async function release(cloudflare: Cloudflare, checks: Checks, log = console.log) {
	const previous = cloudflare.live();
	const version = cloudflare.upload();
	log(`Releasing ${version}. It replaces ${previous}.`);

	try {
		cloudflare.split({ [version]: 0, [previous]: 100 }, 'Release: smoke tests');
		await checks.untilReachable(version);
		checks.smokeTest(version);
		log('✅ 0%: the smoke tests passed');

		cloudflare.split({ [version]: 10, [previous]: 90 }, 'Release: 10% of visitors');
		await checks.watchTraffic(version);
		log('✅ 10%: no errors');

		cloudflare.split({ [version]: 100 }, 'Release: everyone');
		await checks.untilEveryoneHas(version);
		log('✅ 100%: everyone has the new version');
	} catch (error) {
		log(`❌ ${error instanceof Error ? error.message : error}`);
		try {
			cloudflare.split({ [previous]: 100 }, `Rolled back from ${version}`);
			log(`Rolled back to ${previous}`);
		} catch {
			log(`❌ The rollback failed too. Run it by hand: npx wrangler rollback ${previous}`);
		}
		throw error;
	}
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Ask the site for its landing page and report which version answered */
async function visit(site: string, version?: string) {
	const headers: HeadersInit = version
		? { 'Cloudflare-Workers-Version-Overrides': `sonolens="${version}"` }
		: {};
	const response = await fetch(site, { headers, signal: AbortSignal.timeout(5_000) });
	await response.arrayBuffer();
	return { status: response.status, version: response.headers.get('x-sonolens-version') };
}

export function siteChecks(site: string, smokeTest: Checks['smokeTest'], interval = 500): Checks {
	/** A traffic change takes a moment to reach every server, so look for a streak of answers */
	async function untilAnswersComeFrom(version: string, ask: boolean) {
		const STREAK = 10;
		const TRIES = 120;

		for (let tries = 0, streak = 0; tries < TRIES; tries++) {
			const answer = await visit(site, ask ? version : undefined).catch(() => null);
			streak = answer?.version === version ? streak + 1 : 0;
			if (streak === STREAK) return;
			await pause(interval);
		}
		throw new Error(`${site} kept answering with another version`);
	}

	return {
		smokeTest,
		untilReachable: (version) => untilAnswersComeFrom(version, true),
		untilEveryoneHas: (version) => untilAnswersComeFrom(version, false),
		async watchTraffic(version) {
			const VISITS = 150;
			let fromNewVersion = 0;

			for (let i = 0; i < VISITS; i++) {
				const answer = await visit(site);
				if (answer.status >= 500) {
					throw new Error(`Version ${answer.version} answered with a ${answer.status}`);
				}
				if (answer.version === version) fromNewVersion++;
				await pause(interval);
			}
			if (fromNewVersion === 0) throw new Error('The new version got none of the traffic');
		}
	};
}

function wrangler(args: string[], env: Record<string, string> = {}): string {
	return execFileSync('npx', ['wrangler', ...args], {
		encoding: 'utf8',
		env: { ...process.env, ...env },
		stdio: ['ignore', 'pipe', 'inherit']
	});
}

export function cloudflareWorker(commit: string): Cloudflare {
	return {
		upload() {
			const output = join(mkdtempSync(join(tmpdir(), 'release-')), 'output.ndjson');
			wrangler(['versions', 'upload', '--tag', commit, '--message', `Commit ${commit}`], {
				WRANGLER_OUTPUT_FILE_PATH: output
			});

			const entries = readFileSync(output, 'utf8').trim().split('\n');
			return entries.map((line) => JSON.parse(line)).find((entry) => entry.version_id).version_id;
		},
		live() {
			const { versions } = JSON.parse(wrangler(['deployments', 'status', '--json']));
			versions.sort((a: any, b: any) => b.percentage - a.percentage);
			return versions[0].version_id;
		},
		split(shares, reason) {
			const versions = Object.entries(shares).map(([id, share]) => `${id}@${share}%`);
			wrangler(['versions', 'deploy', ...versions, '--yes', '--message', reason]);
		}
	};
}

if (import.meta.main) {
	const site = process.env.SITE_URL;
	if (!site) throw new Error('SITE_URL is not set');

	const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();

	const smokeTest = (version: string) => {
		execFileSync('npm', ['run', 'test:smoke'], {
			env: { ...process.env, PLAYWRIGHT_TEST_BASE_URL: site, SMOKE_VERSION: version },
			stdio: 'inherit'
		});
	};

	const log = (line: string) => {
		console.log(line);
		// Shown on the run's page on GitHub
		if (process.env.GITHUB_STEP_SUMMARY) {
			appendFileSync(process.env.GITHUB_STEP_SUMMARY, `- ${line}\n`);
		}
	};

	await release(cloudflareWorker(commit), siteChecks(site, smokeTest), log);
}
