import { NextResponse } from "next/server";
import { buildApiKeyPreview, getStationStatus } from "@/lib/relay";
import { readStations, writeStations } from "@/lib/storage";
import { Station, TestModelPreset } from "@/lib/types";

type Params = {
  params: Promise<{
    id: string;
  }>;
};

type StationPayload = {
  baseUrl?: string;
  apiKey?: string;
  enabled?: boolean;
  testModelPreset?: TestModelPreset;
  customTestModel?: string;
};

export async function PUT(request: Request, { params }: Params) {
  const { id } = await params;
  const payload = (await request.json()) as StationPayload;
  const stations = await readStations();
  const index = stations.findIndex((station) => station.id === id);

  if (index === -1) {
    return NextResponse.json({ error: "没有找到这个站点。" }, { status: 404 });
  }

  const current = stations[index];
  const nextPreset = payload.testModelPreset || current.testModelPreset || "gpt-5.5";
  const nextCustomTestModel = payload.customTestModel?.trim() ?? current.customTestModel ?? "";

  if (nextPreset === "custom" && !nextCustomTestModel) {
    return NextResponse.json({ error: "选择自定义模型时，模型名不能为空。" }, { status: 400 });
  }

  const apiKey = payload.apiKey?.trim() || current.apiKey;
  const updated: Station = {
    ...current,
    baseUrl: payload.baseUrl?.trim() || current.baseUrl,
    apiKey,
    apiKeyPreview: buildApiKeyPreview(apiKey),
    testModelPreset: nextPreset,
    customTestModel: nextCustomTestModel,
    enabled: typeof payload.enabled === "boolean" ? payload.enabled : current.enabled,
    updatedAt: new Date().toISOString(),
  };
  updated.status = getStationStatus(updated);
  stations[index] = updated;
  await writeStations(stations);

  return NextResponse.json({
    message: "站点已更新。",
    item: updated,
  });
}

export async function DELETE(_: Request, { params }: Params) {
  const { id } = await params;
  const stations = await readStations();
  const index = stations.findIndex((station) => station.id === id);

  if (index === -1) {
    return NextResponse.json({ error: "没有找到这个站点。" }, { status: 404 });
  }

  const [deleted] = stations.splice(index, 1);
  await writeStations(stations);

  return NextResponse.json({
    message: `站点 ${deleted.baseUrl} 已删除。`,
  });
}
