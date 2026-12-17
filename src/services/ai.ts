import * as SecureStore from 'expo-secure-store';

import {
  buildPersonalContext,
  buildUserText,
  MEAL_TOOL,
  parseMealToolInput,
  parseWorkoutToolInput,
  SYSTEM_PROMPT,
  WORKOUT_SYSTEM_PROMPT,
  WORKOUT_TOOL,
  type MealAnalysis,
} from '@/domain/ai';
import type { AiModel, MachineReading } from '@/domain/types';
import { useApp } from '@/store/app';

const KEY_NAME = 'anthropic_api_key';
const ENDPOINT = 'https://api.anthropic.com/v1/messages';

export const AI_MODELS: { id: AiModel; label: string; detail: string }[] = [
  { id: 'claude-opus-5-5', label: 'Opus 5.5', detail: 'Most accurate, slowest' },
  { id: 'claude-sonnet-5-5', label: 'Sonnet 5.5', detail: 'Accurate and quick' },
  { id: 'claude-haiku-5-5', label: 'Haiku 5.5', detail: 'Fastest, cheapest' },
];

export class AiError extends Error {
  constructor(
    public kind: 'no-key' | 'bad-key' | 'rate-limit' | 'network' | 'server' | 'invalid' | 'bad-request',
    message: string,
  ) {
    super(message);
  }
}

export async function getApiKey(): Promise<string | null> {
  const stored = await SecureStore.getItemAsync(KEY_NAME).catch(() => null);
  if (stored) return stored;
  return process.env.EXPO_PUBLIC_ANTHROPIC_API_KEY || null;
}

export async function hasStoredKey(): Promise<boolean> {
  return !!(await SecureStore.getItemAsync(KEY_NAME).catch(() => null));
}

export async function setApiKey(key: string | null): Promise<void> {
  if (key && key.trim()) await SecureStore.setItemAsync(KEY_NAME, key.trim());
  else await SecureStore.deleteItemAsync(KEY_NAME);
}

type ImageInput = { base64: string; mediaType: 'image/jpeg' | 'image/png' };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Tool = { name: string; description: string; strict: true; input_schema: unknown };

/**
 * One strict tool call to Claude, so the answer is always structured. Opus 5.5 and Sonnet 5.5 reject a
 * forced `tool_choice` ("tool"/"any") and every 5.5 model rejects a non-default `temperature`, so the
 * request uses `auto` and the system prompt tells the model to always call the tool. Thinking is on by
 * default on these models and counts toward `max_tokens`, hence the headroom.
 *
 * Retries twice on overload, 5xx or an answer `parse` rejects with 'invalid-response'; never on auth,
 * bad input or a refusal. Any other parse error (e.g. "not a workout display") is passed straight through.
 */
async function callTool<T>(opts: {
  system: string;
  content: unknown[];
  tool: Tool;
  parse: (input: unknown) => T;
  invalidMessage: string;
  signal?: AbortSignal;
  maxTokens?: number;
}): Promise<T> {
  const apiKey = await getApiKey();
  if (!apiKey) throw new AiError('no-key', 'Add your Anthropic API key in Profile to use AI.');
  const { aiModel } = useApp.getState();

  const body = JSON.stringify({
    model: aiModel,
    max_tokens: opts.maxTokens ?? 16000,
    system: opts.system,
    tools: [opts.tool],
    tool_choice: { type: 'auto' },
    messages: [{ role: 'user', content: opts.content }],
  });

  let lastError: AiError | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await sleep(600 * attempt);
    let res: Response;
    try {
      res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body,
        signal: opts.signal,
      });
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e;
      lastError = new AiError('network', "Couldn't reach the AI. Check your connection and try again.");
      continue;
    }

    if (res.status === 401 || res.status === 403) {
      throw new AiError('bad-key', 'Your Anthropic API key was rejected. Check it in Profile.');
    }
    if (res.status === 429) {
      lastError = new AiError('rate-limit', 'Too many requests right now. Try again in a moment.');
      continue;
    }
    if (res.status === 400 || res.status === 404) {
      const detail = await res.json().catch(() => null);
      throw new AiError('bad-request', detail?.error?.message ?? `The AI request was refused (${res.status}).`);
    }
    if (!res.ok) {
      lastError = new AiError('server', `The AI service had a problem (${res.status}). Try again.`);
      continue;
    }

    const json = await res.json();
    if (json?.stop_reason === 'refusal') {
      throw new AiError('invalid', "The AI declined to answer this one. Enter the details yourself.");
    }
    const block = Array.isArray(json?.content)
      ? json.content.find((c: { type: string; name?: string }) => c.type === 'tool_use' && c.name === opts.tool.name)
      : null;
    try {
      return opts.parse(block?.input);
    } catch (e) {
      if ((e as Error).message !== 'invalid-response') throw e;
      lastError = new AiError('invalid', opts.invalidMessage);
    }
  }
  throw lastError ?? new AiError('server', 'Something went wrong. Try again.');
}

const imageBlock = (image: ImageInput) => ({
  type: 'image',
  source: { type: 'base64', media_type: image.mediaType, data: image.base64 },
});

/** Meal from text and/or a photo, with the user's saved meals, notes and corrections as context. */
export async function analyzeMeal(input: { text: string; image?: ImageInput; signal?: AbortSignal }): Promise<MealAnalysis> {
  const { savedMeals, corrections, profile } = useApp.getState();
  const personal = buildPersonalContext({ savedMeals, corrections, foodNotes: profile.foodNotes });
  const content: unknown[] = [];
  if (input.image) content.push(imageBlock(input.image));
  content.push({ type: 'text', text: buildUserText(input.text, !!input.image) });
  return callTool({
    system: personal ? `${SYSTEM_PROMPT}\n\n${personal}` : SYSTEM_PROMPT,
    content,
    tool: MEAL_TOOL,
    parse: parseMealToolInput,
    invalidMessage: "The AI answer couldn't be read. Try again or add more detail.",
    signal: input.signal,
  });
}

/** Reads the stats off a photo of a treadmill / bike / rower display or a fitness-app screen. */
export async function readWorkoutPhoto(input: { image: ImageInput; signal?: AbortSignal }): Promise<MachineReading> {
  try {
    return await callTool({
      system: WORKOUT_SYSTEM_PROMPT,
      content: [imageBlock(input.image), { type: 'text', text: 'Read the workout stats on this display.' }],
      tool: WORKOUT_TOOL,
      parse: parseWorkoutToolInput,
      invalidMessage: "Couldn't read the display. Enter the numbers yourself.",
      signal: input.signal,
      maxTokens: 8000,
    });
  } catch (e) {
    if ((e as Error).message === 'unreadable') {
      throw new AiError('invalid', "Couldn't find workout stats in this photo — it's kept with the workout. Enter the numbers yourself.");
    }
    throw e;
  }
}
