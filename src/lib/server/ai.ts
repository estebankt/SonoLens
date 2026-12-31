/**
 * Reads the mood of a photo with an OpenAI vision model
 */

import OpenAI from 'openai';
import { env } from '$env/dynamic/private';
import type { MoodAnalysis } from '$lib/types/phase2';
import { required } from './config';

const DEFAULT_MODEL = 'gpt-6-luna';

/**
 * Send the photo and the prompt to OpenAI, and return the JSON text it answers with
 */
async function askAboutImage(
	imageBase64: string,
	imageType: string,
	prompt: string
): Promise<string> {
	const openai = new OpenAI({
		apiKey: required('OPENAI_API_KEY'),
		baseURL: env.OPENAI_BASE_URL // Only set by the browser tests
	});

	const response = await openai.chat.completions.create({
		model: env.OPENAI_MODEL || DEFAULT_MODEL,
		messages: [
			{
				role: 'user',
				content: [
					{
						type: 'image_url',
						image_url: {
							url: `data:${imageType};base64,${imageBase64}`,
							detail: 'low' // Photos arrive already shrunk to 512x512
						}
					},
					{
						type: 'text',
						text: prompt
					}
				]
			}
		],
		reasoning_effort: 'low',
		max_completion_tokens: 4000, // The answer is about 500 tokens; reasoning uses the same budget
		response_format: { type: 'json_object' }
	});

	const choice = response.choices[0];
	if (choice?.finish_reason === 'content_filter' || choice?.message.refusal) {
		throw new Error('Image was flagged by OpenAI content policy. Please try a different image.');
	}

	if (!choice?.message.content) {
		throw new Error(`OpenAI returned no content (${choice?.finish_reason ?? 'no choices'})`);
	}

	return choice.message.content;
}

/**
 * Analyze image and extract mood/atmosphere data
 */
export async function analyzeImage(imageBase64: string, imageType: string): Promise<MoodAnalysis> {
	const prompt = `You are an expert music curator. Analyze this image deeply and generate a playlist that feels coherent, intentional, and unified — not just random songs.

Your output MUST be JSON with this exact structure:

{
  "mood_tags": [...],
  "energy_level": "low" | "medium" | "high",
  "emotional_descriptors": [...],
  "atmosphere": "...",
  "recommended_genres": [...],
  "seed_tracks": [...],
  "suggested_playlist_title": "...",
  "confidence_score": 0.0-1.0
}

STRONG CONSTRAINTS FOR BETTER PLAYLISTS:

**1. Cohesion Rule**
All seed_tracks must feel like they belong to **the same playlist**.
They should share:
- similar mood & emotional tone
- similar energy level
- compatible instrumentation
- compatible production style
- compatible eras OR a deliberately blended aesthetic

The playlist must feel *curated*, not random.

**2. Genre Rule**
recommended_genres must:
- be 3–6 genres
- reflect a tight, unified sonic direction
- avoid mixing unrelated genres (e.g., don’t mix metal + classical + EDM)

**3. Track Selection Rules**
seed_tracks must:
- be 8–12 REAL, well-known songs
- match the visual vibe closely
- avoid huge genre jumps
- avoid repeating artists
- reflect the “center of gravity” of the mood
- lean into the strongest visual theme (e.g. nostalgia, melancholy, energy, introspection)

Examples of playlist cohesion:
- “indie dream-pop + soft synth ambience”
- “lofi beats + mellow jazz-hop”
- “cinematic orchestral minimalism”
- “dark synthwave + retro electronics”

**4. Mood Extraction Logic**
The playlist must be based on:
- lighting (warm, cold, neon, natural)
- colors (dark, pastel, saturated)
- composition (busy, empty, balanced)
- subject emotion
- setting (urban, nature, night, rain, cozy, explosive)

**5. Atmosphere Rule**
The atmosphere must be 1–2 sentences describing the *exact vibe* that guides the music.

**6. JSON Formatting Rule**
Respond ONLY with the JSON — no explanations, no markdown, no commentary.

`;

	try {
		const content = await askAboutImage(imageBase64, imageType, prompt);

		// Parse JSON response
		const analysis = JSON.parse(content) as MoodAnalysis;

		// Validate required fields
		if (
			!analysis.mood_tags ||
			!analysis.energy_level ||
			!analysis.recommended_genres ||
			!analysis.suggested_playlist_title
		) {
			throw new Error('Invalid AI response format: missing required fields');
		}

		return analysis;
	} catch (error) {
		console.error('Image analysis failed:', error);
		throw new Error(
			`Failed to analyze image: ${error instanceof Error ? error.message : 'Unknown error'}`
		);
	}
}
