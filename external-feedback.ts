import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { generateObject } from "ai";
import { z } from "zod";

export const externalFeedbackSchema = z.object({
  issues: z.array(z.object({
    line: z.number().int().positive().optional(),
    type: z.enum(["syntax", "logic", "quality", "sensor", "loop"]),
    title: z.string(),
    explanation: z.string(),
    suggestion: z.string(),
  })).max(5),
});

export type ExternalFeedback = z.infer<typeof externalFeedbackSchema>;

type ProviderId = "openrouter" | "gemini" | "groq";
type ProviderConfig = {
  id: ProviderId;
  keys: string[];
  baseUrl: string;
  modelsUrl: string;
  authorization: (key: string) => Record<string, string>;
};

type ModelListPayload = {
  data?: Array<{
    id?: string;
    context_length?: number;
    supported_parameters?: string[];
  }>;
  models?: Array<{
    name?: string;
    supportedGenerationMethods?: string[];
  }>;
};

const modelCache = new Map<ProviderId, string>();
let requestSequence = 0;

function readKeys(name: string) {
  return (process.env[name] ?? "")
    .split(",")
    .map((key) => key.trim())
    .filter(Boolean);
}

function getProviders(): ProviderConfig[] {
  const providers: ProviderConfig[] = [
    {
      id: "openrouter",
      keys: readKeys("PYSER_OPENROUTER_API_KEYS"),
      baseUrl: "https://openrouter.ai/api/v1",
      modelsUrl: "https://openrouter.ai/api/v1/models",
      authorization: (key) => ({ Authorization: `Bearer ${key}` }),
    },
    {
      id: "gemini",
      keys: readKeys("PYSER_GEMINI_API_KEYS"),
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      modelsUrl: "https://generativelanguage.googleapis.com/v1beta/models",
      authorization: (key) => ({ "x-goog-api-key": key }),
    },
    {
      id: "groq",
      keys: readKeys("PYSER_GROQ_API_KEYS"),
      baseUrl: "https://api.groq.com/openai/v1",
      modelsUrl: "https://api.groq.com/openai/v1/models",
      authorization: (key) => ({ Authorization: `Bearer ${key}` }),
    },
  ];
  return providers.filter((provider) => provider.keys.length > 0);
}

function firstPreferred<T>(items: T[], getId: (item: T) => string, patterns: RegExp[]) {
  for (const pattern of patterns) {
    const match = items.find((item) => pattern.test(getId(item)));
    if (match) return match;
  }
  return items[0];
}

function selectModel(provider: ProviderId, payload: ModelListPayload) {
  if (provider === "gemini") {
    const models = (payload.models ?? []).filter((model) =>
      model.name && model.supportedGenerationMethods?.includes("generateContent")
      && !/embed|image|tts|aqa/i.test(model.name),
    );
    const selected = firstPreferred(models, (model) => model.name ?? "", [
      /gemini-[\d.]+-pro/i,
      /gemini-[\d.]+-flash/i,
      /gemini/i,
    ]);
    return selected?.name?.replace(/^models\//, "") ?? "";
  }

  const models = (payload.data ?? []).filter((model) => model.id);
  if (provider === "openrouter") {
    const structuredFree = models.filter((model) =>
      model.id?.endsWith(":free")
      && model.supported_parameters?.includes("structured_outputs"),
    );
    const selected = firstPreferred(structuredFree, (model) => model.id ?? "", [
      /baidu\/ernie-.*flash/i,
      /nvidia\/nemotron-.*super/i,
      /liquid\/lfm/i,
      /qwen.*coder/i,
    ]);
    return selected?.id ?? "";
  }

  const textModels = models.filter((model) => !/whisper|guard|tts|speech|embed|moderation/i.test(model.id ?? ""));
  const selected = firstPreferred(textModels, (model) => model.id ?? "", [
    /gpt-oss-120b/i,
    /llama-.*(?:70b|90b)/i,
    /qwen.*32b/i,
  ]);
  return selected?.id ?? "";
}

async function discoverModel(provider: ProviderConfig, key: string) {
  const cached = modelCache.get(provider.id);
  if (cached) return cached;

  const response = await fetch(provider.modelsUrl, {
    headers: provider.authorization(key),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`${provider.id} model discovery failed: ${response.status}`);
  const model = selectModel(provider.id, await response.json() as ModelListPayload);
  if (!model) throw new Error(`${provider.id} has no suitable structured-output model`);
  modelCache.set(provider.id, model);
  return model;
}

export async function generateExternalObject<S extends z.ZodType>(schema: S, prompt: string): Promise<z.infer<S> | null> {
  const providers = getProviders();
  if (!providers.length) return null;

  const sequence = requestSequence++;
  let lastError: unknown;
  for (const provider of providers) {
    for (let offset = 0; offset < provider.keys.length; offset++) {
      const key = provider.keys[(sequence + offset) % provider.keys.length];
      try {
        const modelId = await discoverModel(provider, key);
        const gateway = createOpenAICompatible({
          name: `pyser-${provider.id}`,
          baseURL: provider.baseUrl,
          apiKey: key,
          includeUsage: true,
          supportsStructuredOutputs: true,
        });
        const { object } = await generateObject({
          model: gateway(modelId),
          schema,
          prompt,
          maxRetries: 0,
          abortSignal: AbortSignal.timeout(40_000),
        });
        return object as z.infer<S>;
      } catch (error) {
        lastError = error;
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("External AI providers are unavailable");
}

export async function generateExternalFeedback(prompt: string): Promise<ExternalFeedback | null> {
  return generateExternalObject(externalFeedbackSchema, prompt) as Promise<ExternalFeedback | null>;
}
