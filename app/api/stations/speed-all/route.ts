import { NextResponse } from "next/server";
import { readLocalSkillById } from "@/lib/local-skills";
import { appendLog, generateLogId, readStations, writeStations } from "@/lib/storage";
import { getStationStatus, testStationSpeed } from "@/lib/relay";
import { withSpeedTestLock } from "@/lib/speed-test-lock";
import { SpeedMetrics, TestScenario } from "@/lib/types";

export async function POST(request: Request) {
  const execution = await withSpeedTestLock(async () => {
    const stations = await readStations();
    const activeStations = stations.filter((station) => station.enabled);
    const payload = (await request.json().catch(() => ({}))) as { scenario?: TestScenario; skillId?: string };
    const scenario = payload.scenario === "complex" ? "complex" : "basic";
    const skill = payload.skillId ? await readLocalSkillById(payload.skillId) : null;
    if (payload.skillId && !skill) {
      return NextResponse.json({ error: "没有找到这个本地 skill，请重新选择。" }, { status: 400 });
    }

    for (const station of activeStations) {
      const result = await testStationSpeed(station, scenario, skill);
      const metrics: SpeedMetrics = result.speedMetrics ?? {};
      const index = stations.findIndex((item) => item.id === station.id);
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
      await appendLog({
        id: generateLogId(),
        stationId: stations[index].id,
        stationName: stations[index].baseUrl,
        type: "speed",
        success: result.success,
        message: result.success ? "批量测速完成。" : result.lastError,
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
    }

    await writeStations(stations);

    return NextResponse.json({
      message: `批量测速完成，共处理 ${activeStations.length} 个站点。`,
    });
  });

  if (!execution.acquired) {
    return NextResponse.json({ error: "已有测速任务正在进行，请等待当前任务完成。" }, { status: 409 });
  }

  return execution.result;
}
