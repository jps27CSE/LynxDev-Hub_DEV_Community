/**
 * AI provider registry for BYOK (bring your own key).
 *
 * ## Why this file has no imports (D12)
 *
 * Same rule as `config/site-notice.ts` (known debt I.9). A `"use client"`
 * component that imports a *value* from a module which reaches `config/db`
 * drags mysql2 and the Node `net`/`tls`/`timers` builtins into the browser
 * bundle, and the build fails on `Can't resolve 'net'` while `tsc` stays green.
 * The provider picker in `/profile` is a client component and needs this data,
 * so this module must stay pure data plus pure functions. **The moment it gains
 * an import, the trap returns.** Type-only imports are erased and would be
 * safe, but there is no reason to have any.
 *
 * ## Why there is no user-supplied base URL (D2)
 *
 * Our server route does a `fetch` to whatever URL is configured here. If the
 * base URL were free text, `POST /api/ai/test` and the mentor route would
 * become an **SSRF proxy**: `http://169.254.169.254/latest/meta-data/` (cloud
 * instance credentials), `http://localhost:6379`, any address inside our
 * network — with the response streamed back to the caller. Blocking private
 * ranges is a denylist arms race that loses to DNS rebinding and redirects; a
 * closed registry is a closed set. Consequence, and it must be said in the UI
 * rather than shown as a disabled field: **"use my own Ollama / proxy" is
 * unsupported in v1.**
 *
 * ## Wire format (D3)
 *
 * Every provider below speaks the OpenAI-compatible
 * `POST {baseUrl}/v1/chat/completions` contract with `Authorization: Bearer`
 * and `choices[0].delta.content` in the SSE stream, which is why one adapter
 * serves all six. Anthropic (`/v1/messages`, `content[0].delta.text`) and
 * Gemini differ genuinely and are deliberately absent.
 *
 * Because the adapter appends `/v1/chat/completions` itself, every `baseUrl`
 * here must be scheme + host only (plus a vendor path segment where the vendor
 * requires one, e.g. Groq's `/openai` and OpenRouter's `/api`): **no trailing
 * slash, and no `/v1` suffix**. `tests/ai-providers.test.ts` pins both.
 *
 * ## Order
 *
 * `AI_PROVIDERS` order is the user-facing order of the provider select, so
 * Mistral first, then the rest in rough popularity order.
 * `AI_PROVIDER_IDS` is derived, not declared a second time.
 *
 * ## URL freshness
 *
 * `keysUrl` / `docsUrl` were checked with `curl` on 2026-12-15: docs pages
 * return 200, and key consoles return 200 or redirect to that provider's sign-in
 * page (which is correct — creating a key requires being signed in). Console
 * paths move, so if one 404s the fix is here and nowhere else. The test suite
 * cannot assert liveness without making `npm test` depend on the network, so it
 * pins the *shape* only; see the note in the test file.
 */

export type AiProviderId =
  | "mistral"
  | "openai"
  | "groq"
  | "deepseek"
  | "openrouter"
  | "together";

export type AiModelSuggestion = {
  /** Exact model id sent upstream. */
  id: string;
  /** Short human label shown on the suggestion chip. */
  label: string;
  /** True for a free-tier route (OpenRouter's `:free` models). */
  free?: boolean;
};

export type AiProvider = {
  id: AiProviderId;
  label: string;
  /** Scheme + host (+ vendor path). No trailing slash, no `/v1` suffix. */
  baseUrl: string;
  /** Prefilled into the model field; the user may type any id the vendor serves. */
  defaultModel: string;
  /** Hint text for the empty model field. */
  modelPlaceholder: string;
  /** Where the user creates a key. */
  keysUrl: string;
  /** Where the user finds valid model ids / API docs. */
  docsUrl: string;
  /** Shown under the field only when the provider has a trap worth stating. */
  note?: string;
  /**
   * Curated starting points rendered as chips under the model field. The field
   * stays free-text — these are suggestions, never an allowlist. Kept static so
   * the UI needs no key or network call to show them; the docs link is the
   * source of truth when the catalog changes.
   */
  suggestedModels?: readonly AiModelSuggestion[];
};

const MISTRAL: AiProvider = {
  id: "mistral",
  label: "Mistral",
  baseUrl: "https://api.mistral.ai",
  defaultModel: "mistral-large-latest",
  modelPlaceholder: "mistral-large-latest",
  keysUrl: "https://console.mistral.ai/api-keys",
  docsUrl: "https://docs.mistral.ai/models",
  note: "Mistral's API has no free chat tier. New accounts need API credits or a paid plan before any model will respond.",
  suggestedModels: [
    { id: "mistral-large-latest", label: "Mistral Large" },
    { id: "mistral-medium-latest", label: "Mistral Medium" },
    { id: "mistral-small-latest", label: "Mistral Small" },
    { id: "codestral-latest", label: "Codestral" },
    { id: "ministral-8b-latest", label: "Ministral 8B" },
  ],
};

const OPENAI: AiProvider = {
  id: "openai",
  label: "OpenAI",
  baseUrl: "https://api.openai.com",
  defaultModel: "gpt-4o-mini",
  modelPlaceholder: "gpt-4o-mini",
  keysUrl: "https://platform.openai.com/api-keys",
  docsUrl: "https://developers.openai.com/api/docs/models",
};

const GROQ: AiProvider = {
  id: "groq",
  label: "Groq",
  baseUrl: "https://api.groq.com/openai",
  defaultModel: "llama-3.3-70b-versatile",
  modelPlaceholder: "llama-3.3-70b-versatile",
  keysUrl: "https://console.groq.com/keys",
  docsUrl: "https://console.groq.com/docs/models",
};

const DEEPSEEK: AiProvider = {
  id: "deepseek",
  label: "DeepSeek",
  baseUrl: "https://api.deepseek.com",
  defaultModel: "deepseek-chat",
  modelPlaceholder: "deepseek-chat",
  keysUrl: "https://platform.deepseek.com/api_keys",
  docsUrl: "https://api-docs.deepseek.com/",
  note: "deepseek-chat is the standard model. deepseek-reasoner sends its thinking in a separate reasoning_content field, which the mentor does not display.",
};

const OPENROUTER: AiProvider = {
  id: "openrouter",
  label: "OpenRouter",
  baseUrl: "https://openrouter.ai/api",
  defaultModel: "anthropic/claude-sonnet-5.5",
  modelPlaceholder: "anthropic/claude-sonnet-5.5",
  keysUrl: "https://openrouter.ai/keys",
  docsUrl: "https://openrouter.ai/models",
  note: "Model ids are vendor-prefixed with a slash, e.g. anthropic/claude-sonnet-5.5. Free models end in :free and are often busy upstream — pick a paid model if a free one is rate-limited.",
  suggestedModels: [
    { id: "anthropic/claude-sonnet-5.5", label: "Claude Sonnet 5.5" },
    { id: "openai/gpt-4o-mini", label: "GPT-4o mini" },
    { id: "z-ai/glm-5.3:free", label: "GLM 5.3", free: true },
    {
      id: "google/gemma-4-31b-it:free",
      label: "Gemma 4 31B",
      free: true,
    },
    {
      id: "nvidia/nemotron-3.5-lightning:free",
      label: "Nemotron 3.5 Lightning",
      free: true,
    },
    {
      id: "recursive/flint-v1.1:free",
      label: "Flint 1.1",
      free: true,
    },
  ],
};

const TOGETHER: AiProvider = {
  id: "together",
  label: "Together AI",
  baseUrl: "https://api.together.xyz",
  defaultModel: "meta-llama/Llama-3.3-70B-Instruct-Turbo",
  modelPlaceholder: "meta-llama/Llama-3.3-70B-Instruct-Turbo",
  keysUrl: "https://api.together.ai/settings/api-keys",
  docsUrl: "https://docs.together.ai/docs/serverless-models",
  note: "Use the full model path from Together's model list, including the meta-llama/ prefix.",
};

/**
 * The v1 providers, in user-facing select order. Every entry is OpenAI
 * wire-compatible (D3); adding one that is not means adding an adapter first.
 */
export const AI_PROVIDERS: readonly AiProvider[] = [
  MISTRAL,
  OPENAI,
  GROQ,
  DEEPSEEK,
  OPENROUTER,
  TOGETHER,
] as const;

/**
 * Derived from `AI_PROVIDERS`, not declared separately: display order then has
 * exactly one source of truth and cannot drift. The tests still pin the order
 * against a hard-coded list, so an accidental reorder of the select is caught.
 */
export const AI_PROVIDER_IDS: readonly AiProviderId[] = AI_PROVIDERS.map(
  (provider) => provider.id,
);

/** The platform's own provider, and the fallback when a user key is absent (D8). */
export const DEFAULT_AI_PROVIDER_ID: AiProviderId = "mistral";

/**
 * Typed as `Record<AiProviderId, AiProvider>` on purpose: if a member is added
 * to `AiProviderId` and no entry is added here, `tsc` fails. That is the
 * compile-time half of the "id added to the type but missing from the array"
 * guard; the other half is the manifest test in both directions.
 */
const PROVIDER_BY_ID: Readonly<Record<AiProviderId, AiProvider>> = {
  mistral: MISTRAL,
  openai: OPENAI,
  groq: GROQ,
  deepseek: DEEPSEEK,
  openrouter: OPENROUTER,
  together: TOGETHER,
};

/**
 * `Object.hasOwn` rather than `id in PROVIDER_BY_ID` or a bare truthiness check:
 * inherited keys such as `__proto__`, `constructor` and `toString` are not own
 * properties, so they must not resolve to a provider. Same guard as
 * `config/cv/templates.ts` and `lib/system-design/registry.ts`.
 */
export function isAiProviderId(value: unknown): value is AiProviderId {
  return typeof value === "string" && Object.hasOwn(PROVIDER_BY_ID, value);
}

/**
 * Resolve a provider. Anything unrecognised — empty string, `"google"`, a
 * stored value from a removed provider, `"__proto__"` — falls back to the
 * default rather than throwing, so a stale database row or pasted id cannot
 * break the settings page or an AI call.
 *
 * Deliberately strict: no trimming and no case folding. `"OpenAI"` is not a
 * provider id, and silently accepting it would let the UI and the stored
 * `provider_id` column disagree about what is stored.
 */
export function getAiProvider(id: string): AiProvider {
  if (isAiProviderId(id)) {
    return PROVIDER_BY_ID[id];
  }
  return PROVIDER_BY_ID[DEFAULT_AI_PROVIDER_ID];
}
