import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [sveltekit()],
	// Images go inside the page too. See bundleStrategy in svelte.config.js.
	build: { assetsInlineLimit: Number.MAX_SAFE_INTEGER },
	server: {
		host: '127.0.0.1',
		port: 5173
	}
});
