import { NextResponse } from "next/server";
import { readLocalSkillById } from "@/lib/local-skills";
import { formatError, getStationStatus, testStationSpeed } from "@/lib/relay";
import { appendLog, generateLogId, readStations, writeStations } from "@/lib/storage";
import { withSpeedTestLock } from "@/lib/speed-test-lock";
import { SpeedMetrics, TestScenario } from "@/lib/types";

type Params = {
  params: Promise<{
    id: string;
  }>;
};

export async function POST(request: Request, { params }: Params) {
  const { id } = await params;
  const stations = await readStations();
  const index = stations.findIndex((station) => station.id === id);

  if (index === -1) {
    return NextResponse.json({ error: "没有找到这个站点。" }, { status: 404 });
  }

  try {
    const execution = await withSpeedTestLock(async () => {
      const payload = (await request.json().catch(() => ({}))) as { scenario?: TestScenario; skillId?: string };
      const scenario = payload.scenario === "complex" ? "complex" : "basic";
      const skill = payload.skillId ? await readLocalSkillById(payload.skillId) : null;
      if (payload.skillId && !skill) {
        return NextResponse.json({ error: "没有找到这个本地 skill，请重新选择。" }, { status: 400 });
      }
      const result = await testStationSpeed(stations[index], scenario, skill);
      const metrics: SpeedMetrics = result.speedMetrics ?? {};
      const previous = stations[index];
      stations[index] = {
        ...previous,
        avgLatencyMs: result.success ? result.avgLatencyMs : previous.avgLatencyMs,
        successRate: result.successRate,
        lastCheckedAt: result.lastCheckedAt,
        lastSucceededAt: result.success ? result.lastCheckedAt : previous.lastSucceededAt,
        lastTestOk: result.success,
        lastError: result.lastError,
        speedMetrics: result.success ? result.speedMetrics : previous.speedMetrics,
        updatedAt: new Date().toISOString(),
      };
      stations[index].status = getStationStatus(stations[index]);
      await writeStations(stations);
      await appendLog({
        id: generateLogId(),
        stationId: stations[index].id,
        stationName: stations[index].baseUrl,
        type: "speed",
        success: result.success,
        message: result.success ? "测速完成。" : result.lastError,
        latencyMs: result.avgLatencyMs,
        firstTokenMs: metrics.firstTokenMs,
        outputTokens: metrics.outputTokens,
        tokensPerSecond: metrics.tokensPerSecond,
        model: metrics.model,
        scenario: metrics.scenario,
        skillId: metrics.skillId,
        skillName: metrics.skillName,
        skillSource: metrics.skillSource,
        createdAt: result.lastCheckedAt,
      });

      return NextResponse.json({
        message: result.success ? "测速完成。" : "测速失败。",
        item: stations[index],
      });
    });

    if (!execution.acquired) {
      return NextResponse.json({ error: "已有测速任务正在进行，请等待当前任务完成。" }, { status: 409 });
    }

    return execution.result;
  } catch (error) {
    return NextResponse.json({ error: formatError(error) }, { status: 500 });
  }
}
