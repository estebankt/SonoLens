<svelte:head>
	<title>Privacy and terms - SonoLens</title>
</svelte:head>

<div class="min-h-screen p-4 sm:p-8">
	<div class="max-w-3xl mx-auto">
		<a href="/" class="font-bold underline">← Back to SonoLens</a>

		<h1 class="mt-6 mb-4 text-4xl sm:text-5xl">Privacy and terms</h1>
		<p class="mb-8">
			SonoLens is a personal project by Mario Guillen. When you log in with Spotify, you agree to
			everything on this page.
		</p>

		<section class="neo-card mb-6">
			<h2 class="mb-3">What SonoLens uses</h2>
			<ul>
				<li>
					<strong>Your Spotify account.</strong> When you log in, SonoLens reads your name, email, picture,
					top artists and tracks, and recently played songs, and shows them on your dashboard. It uses
					your account to search for songs and play them, and it creates a playlist when you press save.
				</li>
				<li>
					<strong>Your photo.</strong> Your browser shrinks it, and SonoLens sends the small copy to
					OpenAI, which describes the mood and suggests songs. If you save the playlist, the photo becomes
					its cover on Spotify. Playlists are saved as public.
				</li>
				<li>
					<strong>The demo.</strong> It shows a sample playlist. Your photo isn't sent to OpenAI, and
					you don't log in to Spotify.
				</li>
			</ul>
		</section>

		<section class="neo-card mb-6">
			<h2 class="mb-3">What it keeps</h2>
			<p>
				SonoLens has no database. Your Spotify login is encrypted and kept in a cookie in your own
				browser. Your photos, your playlists and your Spotify details aren't stored anywhere by
				SonoLens. The server's technical logs are kept for up to 7 days. They show which pages were
				requested, basic connection details and any errors.
			</p>
		</section>

		<section class="neo-card mb-6">
			<h2 class="mb-3">Who else is involved</h2>
			<ul>
				<li>
					<strong>Spotify</strong> handles the login, the songs and the playlists. The music player
					and the cover pictures load straight from Spotify, which may set its own cookies.
					<a href="https://www.spotify.com/legal/privacy-policy/">Spotify's privacy policy</a>
				</li>
				<li>
					<strong>OpenAI</strong> reads the photos. It can keep them for up to 30 days to check for
					abuse, and doesn't train its models on them.
					<a href="https://openai.com/policies/privacy-policy/">OpenAI's privacy policy</a>
				</li>
				<li>
					<strong>Cloudflare</strong> runs the server and keeps its logs.
					<a href="https://www.cloudflare.com/privacypolicy/">Cloudflare's privacy policy</a>
				</li>
			</ul>
			<p class="mt-3">Nobody else gets your data. There are no ads and no analytics.</p>
		</section>

		<section class="neo-card mb-6">
			<h2 class="mb-3">Cookies</h2>
			<ul>
				<li><code>sonolens_session</code> keeps you logged in, for up to 30 days.</li>
				<li>
					<code>spotify_code_verifier</code> protects the login while it happens, for 10 minutes.
				</li>
				<li><code>demo_mode</code> remembers that you're in the demo, for 2 hours.</li>
			</ul>
			<p class="mt-3">
				The site needs these to work, and none of them track you. You can delete or block cookies in
				your browser's settings. Without them you can't log in or use the demo.
			</p>
		</section>

		<section class="neo-card mb-6">
			<h2 class="mb-3">Disconnecting Spotify</h2>
			<p>This button deletes your login from this browser:</p>
			<form method="POST" action="/auth/logout" class="my-4">
				<button type="submit" class="neo-button-secondary">Disconnect Spotify</button>
			</form>
			<p>
				To cancel SonoLens's access completely, open
				<a href="https://www.spotify.com/account/apps/">your apps on Spotify</a> and press "Remove access"
				next to SonoLens. Playlists you saved stay in your account until you delete them there.
			</p>
		</section>

		<section class="neo-card mb-6">
			<h2 class="mb-3">Terms</h2>
			<ul>
				<li>
					SonoLens is provided as is, with no warranties. It makes none on Spotify's behalf either,
					and disclaims all implied warranties for Spotify's platform, service and content,
					including merchantability, fitness for a particular purpose and non-infringement.
				</li>
				<li>
					You may not modify Spotify's platform, service or content, or make derivative works from
					them.
				</li>
				<li>
					You may not decompile, reverse-engineer or disassemble them, as far as the law allows this
					limit.
				</li>
				<li>
					Mario Guillen is responsible for SonoLens. Spotify and other third parties aren't liable
					for it, and Spotify neither made nor endorsed it.
				</li>
				<li>Spotify is a third-party beneficiary of these terms and may enforce them directly.</li>
			</ul>
		</section>

		<section class="neo-card mb-6">
			<h2 class="mb-3">Questions</h2>
			<p>
				Ask Mario through <a href="https://www.mariocodes.space">mariocodes.space</a> or
				<a href="https://github.com/estebankt/SonoLens/issues">SonoLens on GitHub</a>.
			</p>
		</section>

		<p>Last updated December 31, 2026</p>
	</div>
</div>

<style>
	ul {
		list-style: disc;
		padding-left: 1.25rem;
	}

	li + li {
		margin-top: 0.75rem;
	}

	section a {
		font-weight: 700;
		text-decoration: underline;
	}
</style>
