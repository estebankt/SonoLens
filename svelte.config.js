import adapter from '@sveltejs/adapter-cloudflare';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	// Consult https://svelte.dev/docs/kit/integrations
	// for more information about preprocessors
	preprocess: vitePreprocess(),

	kit: {
		adapter: adapter(),
		output: {
			// During a release two versions share the traffic, and neither has the other's files. With its
			// scripts and styles inside, a page can't end up with half of each.
			bundleStrategy: 'inline'
		}
	}
};

export default config;
