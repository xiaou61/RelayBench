import { promises as fs } from "node:fs";
import path from "node:path";
import { Station, StationCheckLog } from "@/lib/types";

const dataDir = path.join(process.cwd(), "data");
const stationsFile = path.join(dataDir, "stations.json");
const logsFile = path.join(dataDir, "logs.json");
let storageQueue = Promise.resolve();

async function ensureStorage() {
  await fs.mkdir(dataDir, { recursive: true });

  for (const file of [stationsFile, logsFile]) {
    try {
      await fs.access(file);
    } catch {
      await fs.writeFile(file, "[]", "utf8");
    }
  }
}

export async function readStations() {
  await ensureStorage();
  const content = await fs.readFile(stationsFile, "utf8");

  return parseStoredArray<Station>(content).map(normalizeStation);
}

export async function writeStations(stations: Station[]) {
  await ensureStorage();
  await queueStorageTask(() => fs.writeFile(stationsFile, JSON.stringify(stations, null, 2), "utf8"));
}

export async function readLogs() {
  await ensureStorage();
  const content = await fs.readFile(logsFile, "utf8");

  return parseStoredArray<StationCheckLog>(content);
}

export async function writeLogs(logs: StationCheckLog[]) {
  await ensureStorage();
  await queueStorageTask(() => fs.writeFile(logsFile, JSON.stringify(logs, null, 2), "utf8"));
}

export async function appendLog(log: StationCheckLog) {
  await queueStorageTask(async () => {
    await ensureStorage();
    const content = await fs.readFile(logsFile, "utf8");
    const logs = parseStoredArray<StationCheckLog>(content);
    logs.unshift(log);
    await fs.writeFile(logsFile, JSON.stringify(logs.slice(0, 200), null, 2), "utf8");
  });
}

export function generateStationId() {
  return `station-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function generateLogId() {
  return `log-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function parseStoredArray<T>(content: string) {
  try {
    return JSON.parse(content) as T[];
  } catch {
    const start = content.indexOf("[");
    const end = content.lastIndexOf("]");
    if (start !== -1 && end !== -1 && end >= start) {
      const candidate = content.slice(start, end + 1);
      try {
        return JSON.parse(candidate) as T[];
      } catch {
        return [];
      }
    }
    return [];
  }
}

function queueStorageTask<T>(task: () => Promise<T>) {
  const run = storageQueue.then(task, task);
  storageQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function normalizeStation(station: Station): Station {
  const hasMetrics =
    typeof station.speedMetrics?.totalMs === "number" ||
    typeof station.speedMetrics?.firstTokenMs === "number" ||
    typeof station.speedMetrics?.outputTokens === "number";
  const inferredSuccess = typeof station.lastTestOk === "boolean" ? station.lastTestOk : Boolean(station.lastCheckedAt && !station.lastError);
  const inferredLastSucceededAt =
    station.lastSucceededAt || (inferredSuccess && (hasMetrics || typeof station.avgLatencyMs === "number") ? station.lastCheckedAt : "");

  return {
    ...station,
    testModelPreset: station.testModelPreset || "gpt-5.5",
    customTestModel: station.customTestModel || "",
    lastSucceededAt: inferredLastSucceededAt,
    lastTestOk: inferredSuccess,
  };
}
