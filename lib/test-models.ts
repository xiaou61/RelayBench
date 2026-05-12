import { Station, TestModelPreset } from "@/lib/types";

export const testModelOptions: Array<{ value: TestModelPreset; label: string; aliases?: string[] }> = [
  { value: "gpt-5.5", label: "GPT-5.5", aliases: ["gpt55", "gpt-5.5", "gpt 5.5"] },
  { value: "gpt-5", label: "GPT-5", aliases: ["gpt5", "gpt-5", "gpt 5"] },
  { value: "gpt-4.1", label: "GPT-4.1", aliases: ["gpt41", "gpt-4.1", "gpt 4.1"] },
  { value: "gpt-4o-mini", label: "GPT-4o mini", aliases: ["gpt4omini", "gpt-4o-mini", "gpt 4o mini"] },
  { value: "claude-3-5-haiku", label: "Claude 3.5 Haiku", aliases: ["claude-3-5-haiku-latest", "claude35haiku"] },
  { value: "claude-3-7-sonnet", label: "Claude 3.7 Sonnet", aliases: ["claude-3-7-sonnet-latest", "claude37sonnet"] },
  { value: "gemini-2.0-flash", label: "Gemini 2.0 Flash", aliases: ["gemini20flash", "gemini-2.0-flash"] },
  { value: "gemini-2.5-pro", label: "Gemini 2.5 Pro", aliases: ["gemini25pro", "gemini-2.5-pro"] },
  { value: "qwen-plus", label: "Qwen Plus", aliases: ["qwenplus", "qwen-plus"] },
  { value: "deepseek-chat", label: "DeepSeek Chat", aliases: ["deepseekchat", "deepseek-chat"] },
  { value: "custom", label: "自定义模型" },
];

const defaultPreset = "gpt-5.5";

export function getDefaultTestModelLabel() {
  return testModelOptions.find((option) => option.value === defaultPreset)?.label || defaultPreset;
}

export function getStationRequestedModel(station: Station) {
  if (station.testModelPreset === "custom") {
    return station.customTestModel?.trim() || "";
  }

  return station.testModelPreset || defaultPreset;
}

export function getStationModelLabel(station: Pick<Station, "testModelPreset" | "customTestModel">) {
  if (station.testModelPreset === "custom") {
    return station.customTestModel?.trim() || "自定义模型";
  }

  return testModelOptions.find((option) => option.value === (station.testModelPreset || defaultPreset))?.label || getStationRequestedModel(station as Station);
}

export function matchRequestedModel(modelIds: string[], requestedModel: string) {
  const normalizedRequested = normalizeModel(requestedModel);
  const preset = testModelOptions.find((option) => option.value === requestedModel);
  const aliases = preset?.aliases || [requestedModel];
  const normalizedAliases = aliases.map(normalizeModel);

  return (
    modelIds.find((id) => normalizeModel(id) === normalizedRequested) ||
    modelIds.find((id) => normalizedAliases.includes(normalizeModel(id))) ||
    modelIds.find((id) => normalizedAliases.some((alias) => normalizeModel(id).includes(alias))) ||
    null
  );
}

function normalizeModel(value: string) {
  return value.toLowerCase().replace(/[\s._-]/g, "");
}
