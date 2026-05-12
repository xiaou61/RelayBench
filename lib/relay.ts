import { LocalSkill, SpeedMetrics, Station, TestScenario } from "@/lib/types";
import { getDefaultTestModelLabel, getStationRequestedModel, matchRequestedModel } from "@/lib/test-models";
const REQUEST_TIMEOUT_MS = 45000;

function normalizeBaseUrl(baseUrl: string) {
  return baseUrl.replace(/\/+$/, "");
}

function buildEndpointCandidates(baseUrl: string, suffix: string) {
  const normalized = normalizeBaseUrl(baseUrl);
  const paths = new Set<string>();
  paths.add(`${normalized}${suffix}`);
  if (!normalized.endsWith("/v1")) {
    paths.add(`${normalized}/v1${suffix}`);
  }
  return Array.from(paths);
}

async function fetchWithFriendlyErrors(url: string, init: RequestInit) {
  try {
    return await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new Error(describeFetchError(url, error));
  }
}

function describeFetchError(url: string, error: unknown) {
  if (!(error instanceof Error)) {
    return `请求 ${url} 失败。`;
  }

  const message = error.message.toLowerCase();
  if (message.includes("timeout")) {
    return `请求 ${url} 超时。`;
  }
  if (message.includes("certificate") || message.includes("self-signed") || message.includes("tls")) {
    return `请求 ${url} 失败：TLS 或证书异常。`;
  }
  if (message.includes("econnrefused")) {
    return `请求 ${url} 被拒绝连接。`;
  }
  if (message.includes("enotfound") || message.includes("eai_again") || message.includes("dns")) {
    return `请求 ${url} 失败：DNS 解析异常。`;
  }
  if (message.includes("fetch failed")) {
    return `请求 ${url} 失败：网络握手或上游连接异常。`;
  }

  return `请求 ${url} 失败：${error.message}`;
}

export function getStationLabel(baseUrl: string) {
  try {
    const url = new URL(baseUrl);
    return url.host;
  } catch {
    return baseUrl;
  }
}

function pickTestModel(modelIds: string[], station: Station) {
  const excludedKeywords = [
    "audio",
    "image",
    "embedding",
    "rerank",
    "tts",
    "whisper",
    "transcription",
    "moderation",
    "omni-moderation",
    "realtime",
    "vision-preview",
    "instruct",
  ];
  const filtered = modelIds.filter((id) => {
    const lower = id.toLowerCase();
    return !excludedKeywords.some((keyword) => lower.includes(keyword));
  });
  const pool = filtered.length > 0 ? filtered : modelIds;
  const requestedModel = getStationRequestedModel(station);
  const exactMatch = matchRequestedModel(pool, requestedModel);

  if (exactMatch) {
    return exactMatch;
  }

  throw new Error(`当前站点未提供测试模型 ${requestedModel}。`);
}

async function fetchAvailableModels(station: Station) {
  let lastError = "模型列表获取失败。";

  for (const endpoint of buildEndpointCandidates(station.baseUrl, "/models")) {
    let response: Response;
    try {
      response = await fetchWithFriendlyErrors(endpoint, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${station.apiKey}`,
        },
      });
    } catch (error) {
      lastError = formatError(error);
      continue;
    }
    const text = await response.text();

    if (!response.ok) {
      lastError = `模型列表获取失败 (${response.status}) ${text.slice(0, 160)}`;
      continue;
    }

    const payload = parseJsonSafe(text) as { data?: Array<{ id?: string }> } | null;
    if (!payload) {
      lastError = "模型列表接口返回的不是有效 JSON。";
      continue;
    }

    const modelIds = (payload.data || []).map((item) => item.id).filter((id): id is string => Boolean(id));
    if (modelIds.length > 0) {
      return modelIds;
    }

    lastError = "没有从 /models 接口拿到可用模型。";
  }

  throw new Error(lastError);
}

function estimateTokensFromText(text: string) {
  const trimmed = text.trim();
  if (!trimmed) {
    return 0;
  }

  return Math.max(1, Math.round(trimmed.length / 4));
}

function parseJsonSafe(text: string) {
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function extractMessageText(payload: Record<string, unknown>) {
  const choices = Array.isArray(payload.choices) ? payload.choices : [];
  const firstChoice = choices[0] as Record<string, unknown> | undefined;
  const message = firstChoice?.message as Record<string, unknown> | undefined;
  const content = message?.content;

  if (typeof content === "string") {
    return content;
  }

  if (Array.isArray(content)) {
    return content
      .map((item) => {
        if (item && typeof item === "object" && "text" in item) {
          const text = (item as Record<string, unknown>).text;
          return typeof text === "string" ? text : "";
        }
        return "";
      })
      .join("");
  }

  return "";
}

function buildScenarioPayload(model: string, scenario: TestScenario, skill?: LocalSkill | null) {
  const skillTitle = skill?.title || "relay-benchmark";
  const skillDescription = skill?.description || "Benchmark an AI relay with a realistic Codex-style instruction flow.";
  const skillHeadings = skill?.headings?.length ? skill.headings.join(", ") : "core workflow";

  if (scenario === "complex") {
    return {
      model,
      stream: true,
      stream_options: {
        include_usage: true,
      },
      temperature: 0.2,
      max_tokens: 420,
      messages: [
        {
          role: "system",
          content:
            `You are simulating Codex executing the local skill "${skillTitle}". ` +
            `Follow this skill summary: ${skillDescription} ` +
            `Key sections: ${skillHeadings}. ` +
            "Be precise, actionable, and structured.",
        },
        {
          role: "user",
          content:
            `A user asked to use the local skill "${skill?.name || skillTitle}" on a real project. ` +
            "Write in English and include: a short diagnosis paragraph, a plain-text table with columns step, purpose, risk, output, " +
            "and a final recommendation paragraph. Keep it around 250 to 350 words.",
        },
      ],
    };
  }

  return {
    model,
    stream: true,
    stream_options: {
      include_usage: true,
    },
    temperature: 0,
    max_tokens: 80,
    messages: [
      {
        role: "system",
        content:
          `You are simulating Codex using the local skill "${skillTitle}". ` +
          `Skill summary: ${skillDescription}.`,
      },
      {
        role: "user",
        content: `In one short English sentence, say how you would use the skill "${skill?.name || skillTitle}" for a real task.`,
      },
    ],
  };
}

function buildAttempts(model: string, scenario: TestScenario, skill?: LocalSkill | null) {
  const basePayload = buildScenarioPayload(model, scenario, skill);

  return [
    { payload: basePayload, mode: "stream-usage" as const },
    {
      payload: {
        ...basePayload,
        stream_options: undefined,
      },
      mode: "stream-basic" as const,
    },
    {
      payload: {
        ...basePayload,
        stream: false,
      },
      mode: "json" as const,
    },
  ];
}

async function runJsonAttempt(
  station: Station,
  payload: Record<string, unknown>,
  model: string,
  scenario: TestScenario,
  startedAt: number,
  skill?: LocalSkill | null,
) {
  let lastError = "测速失败。";

  for (const endpoint of buildEndpointCandidates(station.baseUrl, "/chat/completions")) {
    let response: Response;
    try {
      response = await fetchWithFriendlyErrors(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${station.apiKey}`,
        },
        body: JSON.stringify(payload),
      });
    } catch (error) {
      lastError = formatError(error);
      continue;
    }
    const text = await response.text();
    const totalMs = Date.now() - startedAt;

    if (!response.ok) {
      lastError = `测速失败 (${response.status}) ${text.slice(0, 180)}`;
      continue;
    }

    const parsed = parseJsonSafe(text);
    if (!parsed) {
      lastError = "接口有响应，但返回不是有效 JSON。";
      continue;
    }

    const outputText = extractMessageText(parsed);
    const usage = (parsed.usage as Record<string, unknown> | undefined) || {};
    const usageCompletionTokens =
      typeof usage.completion_tokens === "number" ? usage.completion_tokens : estimateTokensFromText(outputText);
    const tokensPerSecond =
      totalMs > 0 && usageCompletionTokens > 0 ? Number(((usageCompletionTokens / totalMs) * 1000).toFixed(2)) : null;

    return {
      ok: true as const,
      result: {
        success: true,
        avgLatencyMs: totalMs,
        successRate: 100,
        lastCheckedAt: new Date().toISOString(),
        lastError: "",
        speedMetrics: {
          model,
          scenario,
          skillId: skill?.id,
          skillName: skill?.name,
          skillSource: skill?.source,
          firstTokenMs: null,
          totalMs,
          outputTokens: usageCompletionTokens,
          outputTokensEstimated: typeof usage.completion_tokens !== "number",
          tokensPerSecond,
        } satisfies SpeedMetrics,
      },
    };
  }

  return {
    ok: false as const,
    error: lastError,
  };
}

async function runStreamingAttempt(
  station: Station,
  payload: Record<string, unknown>,
  model: string,
  scenario: TestScenario,
  startedAt: number,
  skill?: LocalSkill | null,
) {
  let lastError = "测速失败。";

  for (const endpoint of buildEndpointCandidates(station.baseUrl, "/chat/completions")) {
    let response: Response;
    try {
      response = await fetchWithFriendlyErrors(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${station.apiKey}`,
        },
        body: JSON.stringify(payload),
      });
    } catch (error) {
      lastError = formatError(error);
      continue;
    }

    if (!response.ok) {
      const text = await response.text();
      lastError = `测速失败 (${response.status}) ${text.slice(0, 180)}`;
      continue;
    }

    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const text = await response.text();
      const parsed = parseJsonSafe(text);
      if (!parsed) {
        lastError = "接口有响应，但返回不是有效 JSON。";
        continue;
      }

      const totalMs = Date.now() - startedAt;
      const outputText = extractMessageText(parsed);
      const usage = (parsed.usage as Record<string, unknown> | undefined) || {};
      const outputTokens =
        typeof usage.completion_tokens === "number" ? usage.completion_tokens : estimateTokensFromText(outputText);

      return {
        ok: true as const,
        result: {
          success: true,
          avgLatencyMs: totalMs,
          successRate: 100,
          lastCheckedAt: new Date().toISOString(),
          lastError: "",
          speedMetrics: {
            model,
            scenario,
            skillId: skill?.id,
            skillName: skill?.name,
            skillSource: skill?.source,
            firstTokenMs: null,
            totalMs,
            outputTokens,
            outputTokensEstimated: typeof usage.completion_tokens !== "number",
            tokensPerSecond: totalMs > 0 ? Number(((outputTokens / totalMs) * 1000).toFixed(2)) : null,
          } satisfies SpeedMetrics,
        },
      };
    }

    if (!response.body) {
      lastError = "测速失败：接口未返回可读取的响应体。";
      continue;
    }

    const decoder = new TextDecoder();
    const reader = response.body.getReader();
    let buffer = "";
    let outputText = "";
    let firstTokenMs: number | null = null;
    let usageCompletionTokens: number | null = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      const chunks = buffer.split(/\r?\n\r?\n/);
      buffer = chunks.pop() || "";

      for (const chunk of chunks) {
        const lines = chunk.split(/\r?\n/);
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith("data:")) {
            continue;
          }

          const data = line.slice(5).trim();
          if (!data || data === "[DONE]") {
            continue;
          }

          const parsed = parseJsonSafe(data);
          if (!parsed) {
            continue;
          }

          const choices = Array.isArray(parsed.choices) ? parsed.choices : [];
          const firstChoice = choices[0] as Record<string, unknown> | undefined;
          const delta = (firstChoice?.delta as Record<string, unknown> | undefined) || {};
          const chunkText = typeof delta.content === "string" ? delta.content : "";
          if (chunkText && firstTokenMs === null) {
            firstTokenMs = Date.now() - startedAt;
          }
          if (chunkText) {
            outputText += chunkText;
          }

          const usage = parsed.usage as Record<string, unknown> | undefined;
          if (usage && typeof usage.completion_tokens === "number") {
            usageCompletionTokens = usage.completion_tokens;
          }
        }
      }
    }

    const totalMs = Date.now() - startedAt;
    const outputTokens = usageCompletionTokens ?? estimateTokensFromText(outputText);
    const outputTokensEstimated = usageCompletionTokens == null;
    const generationWindowMs = firstTokenMs && totalMs > firstTokenMs ? totalMs - firstTokenMs : totalMs;
    const tokensPerSecond =
      generationWindowMs > 0 && outputTokens > 0 ? Number(((outputTokens / generationWindowMs) * 1000).toFixed(2)) : null;

    if (!outputText.trim() && !outputTokens) {
      lastError = "流式响应格式不兼容，未解析到有效输出。";
      continue;
    }

    return {
      ok: true as const,
      result: {
        success: true,
        avgLatencyMs: totalMs,
        successRate: 100,
        lastCheckedAt: new Date().toISOString(),
        lastError: "",
        speedMetrics: {
          model,
          scenario,
          skillId: skill?.id,
          skillName: skill?.name,
          skillSource: skill?.source,
          firstTokenMs,
          totalMs,
          outputTokens,
          outputTokensEstimated,
          tokensPerSecond,
        } satisfies SpeedMetrics,
      },
    };
  }

  return {
    ok: false as const,
    error: lastError,
  };
}

export async function testStationSpeed(station: Station, scenario: TestScenario = "basic", skill?: LocalSkill | null) {
  try {
    const modelIds = await fetchAvailableModels(station);
    const model = pickTestModel(modelIds, station);
    let lastError = "测速失败。";

    for (const attempt of buildAttempts(model, scenario, skill)) {
      const startedAt = Date.now();
      const result =
        attempt.mode === "json"
          ? await runJsonAttempt(station, attempt.payload as Record<string, unknown>, model, scenario, startedAt, skill)
          : await runStreamingAttempt(station, attempt.payload as Record<string, unknown>, model, scenario, startedAt, skill);

      if (result.ok) {
        return result.result;
      }

      lastError = result.error;
    }

    return {
      success: false,
      avgLatencyMs: null,
      successRate: 0,
      lastCheckedAt: new Date().toISOString(),
      lastError,
      speedMetrics: {
        model,
        scenario,
        skillId: skill?.id,
        skillName: skill?.name,
        skillSource: skill?.source,
      },
    };
  } catch (error) {
    return {
      success: false,
      avgLatencyMs: null,
      successRate: 0,
      lastCheckedAt: new Date().toISOString(),
      lastError: formatError(error),
      speedMetrics: {
        scenario,
        skillId: skill?.id,
        skillName: skill?.name,
        skillSource: skill?.source,
      },
    };
  }
}

export function getStationStatus(station: Station) {
  if (!station.enabled) {
    return "critical" as const;
  }

  if (typeof station.successRate === "number" && station.successRate < 90) {
    return "warning" as const;
  }

  if (typeof station.speedMetrics?.firstTokenMs === "number" && station.speedMetrics.firstTokenMs > 4000) {
    return "warning" as const;
  }

  if (typeof station.avgLatencyMs === "number" && station.avgLatencyMs > 8000) {
    return "warning" as const;
  }

  return "healthy" as const;
}

export function buildApiKeyPreview(apiKey: string) {
  if (!apiKey) {
    return "";
  }

  if (apiKey.length <= 8) {
    return "*".repeat(apiKey.length);
  }

  return `${apiKey.slice(0, 4)}...${apiKey.slice(-4)}`;
}

export function formatError(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  return "发生了未知错误。";
}

export function getFixedTestModelLabel() {
  return getDefaultTestModelLabel();
}
