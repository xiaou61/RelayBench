import { NextResponse } from "next/server";
import { buildApiKeyPreview, getStationStatus } from "@/lib/relay";
import { generateStationId, readStations, writeStations } from "@/lib/storage";
import { Station, TestModelPreset } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const items = await readStations();
  return NextResponse.json({
    items,
  });
}

export async function POST(request: Request) {
  const payload = (await request.json()) as {
    baseUrl?: string;
    apiKey?: string;
    testModelPreset?: TestModelPreset;
    customTestModel?: string;
  };

  if (!payload.baseUrl?.trim() || !payload.apiKey?.trim()) {
    return NextResponse.json({ error: "Base URL 和 API Key 不能为空。" }, { status: 400 });
  }

  if (payload.testModelPreset === "custom" && !payload.customTestModel?.trim()) {
    return NextResponse.json({ error: "选择自定义模型时，模型名不能为空。" }, { status: 400 });
  }

  const stations = await readStations();
  const now = new Date().toISOString();
  const item: Station = {
    id: generateStationId(),
    baseUrl: payload.baseUrl.trim(),
    apiKey: payload.apiKey.trim(),
    apiKeyPreview: buildApiKeyPreview(payload.apiKey.trim()),
    testModelPreset: payload.testModelPreset || "gpt-5.5",
    customTestModel: payload.customTestModel?.trim() || "",
    providerType: "openai_compatible",
    enabled: true,
    avgLatencyMs: null,
    successRate: null,
    lastCheckedAt: "",
    lastSucceededAt: "",
    lastTestOk: false,
    lastError: "",
    status: "warning",
    speedMetrics: {},
    createdAt: now,
    updatedAt: now,
  };
  item.status = getStationStatus(item);

  stations.unshift(item);
  await writeStations(stations);

  return NextResponse.json({
    message: "站点已保存。",
    item,
  });
}
