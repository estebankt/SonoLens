import { describe, it, expect, beforeEach, vi } from 'vitest';

const { create, client, env } = vi.hoisted(() => ({
	create: vi.fn(),
	client: vi.fn(),
	env: { OPENAI_API_KEY: 'test-key' } as Record<string, string>
}));
vi.mock('$env/dynamic/private', () => ({ env }));
vi.mock('openai', () => ({
	default: class {
		chat = { completions: { create } };
		constructor(options: unknown) {
			client(options);
		}
	}
}));

import { analyzeImage } from '$lib/server/ai';
import { mockMoodAnalysis } from '../helpers/fixtures';

function modelAnswers(message: object, finish_reason = 'stop') {
	create.mockResolvedValue({ choices: [{ message, finish_reason }] });
}

describe('analyzeImage', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.spyOn(console, 'error').mockImplementation(() => {});
		env.OPENAI_API_KEY = 'test-key';
		delete env.OPENAI_MODEL;
		modelAnswers({ content: JSON.stringify(mockMoodAnalysis) });
	});

	it('should return the mood the model describes', async () => {
		expect(await analyzeImage('aGk=', 'image/jpeg')).toEqual(mockMoodAnalysis);
	});

	it('should send the photo with settings that reasoning models accept', async () => {
		await analyzeImage('aGk=', 'image/jpeg');

		const request = create.mock.calls[0][0];
		expect(request.model).toBe('gpt-6-luna');
		expect(request.messages[0].content[0].image_url.url).toBe('data:image/jpeg;base64,aGk=');
		expect(request).toHaveProperty('max_completion_tokens');
		expect(request).not.toHaveProperty('max_tokens');
	});

	it('should use another model when one is set', async () => {
		env.OPENAI_MODEL = 'another-model';
		await analyzeImage('aGk=', 'image/jpeg');

		expect(create.mock.calls[0][0].model).toBe('another-model');
	});

	it('should only need the key when it reads a photo', async () => {
		expect(client).not.toHaveBeenCalled();

		env.OPENAI_API_KEY = '';
		await expect(analyzeImage('aGk=', 'image/jpeg')).rejects.toThrow('OPENAI_API_KEY is not set');
	});

	it.each([
		['a refusal', { content: null, refusal: 'No' }, 'stop', 'different image'],
		['a filtered answer', { content: null }, 'content_filter', 'different image'],
		['an empty answer', { content: null }, 'length', 'no content (length)'],
		['text that is not JSON', { content: 'Sure! Here you go' }, 'stop', 'Failed to analyze image'],
		['missing fields', { content: '{"mood_tags":["calm"]}' }, 'stop', 'missing required fields']
	])('should fail clearly on %s', async (_, message, finishReason, expected) => {
		modelAnswers(message, finishReason);
		await expect(analyzeImage('aGk=', 'image/jpeg')).rejects.toThrow(expected);
	});
});
