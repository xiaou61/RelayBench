"use client";

import { useEffect, useMemo, useState } from "react";
import { StatusPill } from "@/components/status-pill";
import { getStationLabel } from "@/lib/relay";
import { getDefaultTestModelLabel, getStationModelLabel, testModelOptions } from "@/lib/test-models";
import { LocalSkill, Station, StationCheckLog, TestModelPreset, TestScenario } from "@/lib/types";

type StationFormState = {
  baseUrl: string;
  apiKey: string;
  testModelPreset: TestModelPreset;
  customTestModel: string;
};

const initialForm: StationFormState = {
  baseUrl: "",
  apiKey: "",
  testModelPreset: "gpt-5.5",
  customTestModel: "",
};

function formatLocalTime(value?: string) {
  if (!value) {
    return "-";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return date.toLocaleString("zh-CN");
}

export function StationsManager() {
  const defaultModelLabel = getDefaultTestModelLabel();
  const [stations, setStations] = useState<Station[]>([]);
  const [logs, setLogs] = useState<StationCheckLog[]>([]);
  const [skills, setSkills] = useState<LocalSkill[]>([]);
  const [selectedSkillId, setSelectedSkillId] = useState("");
  const [form, setForm] = useState<StationFormState>(initialForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [scenario, setScenario] = useState<TestScenario>("complex");
  const [progressValue, setProgressValue] = useState(0);
  const speedBusy = busyId === "speed-all" || busyId?.endsWith(":speed");
  const selectedSkill = skills.find((skill) => skill.id === selectedSkillId) || null;
  const progressLabel = useMemo(() => {
    if (!speedBusy) {
      return "";
    }
    if (progressValue < 18) {
      return "正在读取站点模型列表...";
    }
    if (progressValue < 42) {
      return "正在建立连接并发送测试请求...";
    }
    if (progressValue < 76) {
      return "正在等待首字 Token 与正文输出...";
    }
    if (progressValue < 100) {
      return "正在整理延迟、吞吐和日志...";
    }
    return "测试即将完成...";
  }, [progressValue, speedBusy]);
  const runningLabel =
    busyId === "speed-all"
      ? "正在执行全站 Skill 测试，请等待当前任务完成。"
      : speedBusy
        ? "正在执行单站 Skill 测试，请等待当前任务完成。"
        : "";

  useEffect(() => {
    if (!speedBusy) {
      setProgressValue(0);
      return;
    }

    setProgressValue(6);
    const timer = window.setInterval(() => {
      setProgressValue((current) => {
        if (current >= 92) {
          return current;
        }
        if (current < 36) {
          return current + 5;
        }
        if (current < 70) {
          return current + 3;
        }
        return current + 2;
      });
    }, 500);

    return () => window.clearInterval(timer);
  }, [speedBusy]);

  async function loadResources() {
    setLoading(true);
    setLoadFailed(false);

    try {
      const [stationsResponse, logsResponse, skillsResponse] = await Promise.all([
        fetch("/api/stations", { cache: "no-store" }),
        fetch("/api/logs", { cache: "no-store" }),
        fetch("/api/skills", { cache: "no-store" }),
      ]);

      if (!stationsResponse.ok || !logsResponse.ok || !skillsResponse.ok) {
        throw new Error("站点、日志或本地 skill 列表加载失败。");
      }

      const stationPayload = (await stationsResponse.json()) as { items?: Station[] };
      const logPayload = (await logsResponse.json()) as { items?: StationCheckLog[] };
      const skillPayload = (await skillsResponse.json()) as { items?: LocalSkill[] };
      const nextSkills = Array.isArray(skillPayload.items) ? skillPayload.items : [];

      setStations(Array.isArray(stationPayload.items) ? stationPayload.items : []);
      setLogs(Array.isArray(logPayload.items) ? logPayload.items.slice(0, 12) : []);
      setSkills(nextSkills);
      setSelectedSkillId((current) => current || nextSkills[0]?.id || "");
    } catch (error) {
      setLoadFailed(true);
      setStations([]);
      setLogs([]);
      setSkills([]);
      setMessage(error instanceof Error ? error.message : "加载 Skill 测试器失败。");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadResources();
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (form.testModelPreset === "custom" && !form.customTestModel.trim()) {
      setMessage("选择自定义模型时，请填写模型名。");
      return;
    }
    setSubmitting(true);
    setMessage("");

    const response = await fetch(editingId ? `/api/stations/${editingId}` : "/api/stations", {
      method: editingId ? "PUT" : "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(form),
    });
    const payload = (await response.json()) as { message?: string; error?: string };

    setSubmitting(false);

    if (!response.ok) {
      setMessage(payload.error || "保存失败。");
      return;
    }

    setMessage(payload.message || (editingId ? "站点已更新。" : "站点已保存。"));
    setForm(initialForm);
    setEditingId(null);
    await loadResources();
  }

  async function runAction(id: string) {
    if (!selectedSkillId) {
      setMessage("请先选择一个本地 skill，再执行中转站测试。");
      return;
    }

    setBusyId(`${id}:speed`);
    setMessage("");
    const response = await fetch(`/api/stations/${id}/speed`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ scenario, skillId: selectedSkillId }),
    });
    const payload = (await response.json()) as { message?: string; error?: string };
    setProgressValue(100);
    setBusyId(null);
    setMessage(payload.error || payload.message || "Skill 测试完成。");
    await loadResources();
  }

  async function runBatch() {
    if (!selectedSkillId) {
      setMessage("请先选择一个本地 skill，再执行全站测试。");
      return;
    }

    setBusyId("speed-all");
    setMessage("");
    const response = await fetch("/api/stations/speed-all", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ scenario, skillId: selectedSkillId }),
    });
    const payload = (await response.json()) as { message?: string; error?: string };
    setProgressValue(100);
    setBusyId(null);
    setMessage(payload.error || payload.message || "批量 Skill 测试完成。");
    await loadResources();
  }

  async function deleteStation(id: string) {
    setBusyId(`delete:${id}`);
    setMessage("");
    const response = await fetch(`/api/stations/${id}`, { method: "DELETE" });
    const payload = (await response.json()) as { message?: string; error?: string };
    setBusyId(null);
    setMessage(payload.message || payload.error || "删除完成。");
    if (editingId === id) {
      setEditingId(null);
      setForm(initialForm);
    }
    await loadResources();
  }

  function startEdit(station: Station) {
    setEditingId(station.id);
    setForm({
      baseUrl: station.baseUrl,
      apiKey: station.apiKey,
      testModelPreset: station.testModelPreset || "gpt-5.5",
      customTestModel: station.customTestModel || "",
    });
  }

  function updateField<K extends keyof StationFormState>(key: K, value: StationFormState[K]) {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));
  }

  return (
    <>
      <section className="tester-hero">
        <div className="tester-hero-main">
          <span className="eyebrow">Skill 测试器是干什么的</span>
          <h2>它会拿同一个任务语境，去压测不同中转站的真实响应手感。</h2>
          <p>
            你选一个本地 skill，再选一个测试模型，系统会把这份任务语境发给各个中转站，比较首字
            Token、总耗时、输出速度和稳定性。它不是在测“谁能返回 200”，而是在测“哪个站点跑你的真实任务更顺”。
          </p>
          <div className="hero-chip-row">
            <span className="hero-chip">同一 Skill</span>
            <span className="hero-chip">同一模型</span>
            <span className="hero-chip">比较响应手感</span>
          </div>
        </div>
        <aside className="tester-hero-side">
          <div className="side-stat">
            <span>默认模型</span>
            <strong>{defaultModelLabel}</strong>
          </div>
          <div className="side-stat">
            <span>可选预设</span>
            <strong>{testModelOptions.length - 1} 个</strong>
          </div>
          <div className="side-stat">
            <span>测试维度</span>
            <strong>延迟 / 吞吐 / 稳定性</strong>
          </div>
        </aside>
      </section>

      <div className="panel console-panel" style={{ marginBottom: 24 }}>
        <div className="section-header">
          <h3>{editingId ? "编辑中转站" : "录入中转站"}</h3>
          <p>每个站点都可以保存自己的默认测试模型。你可以用预设，也可以直接填自定义模型名。</p>
        </div>

        <div className="controls-grid">
          <div className="field">
            <label htmlFor="skillSelect">本地 Skill</label>
            <select id="skillSelect" value={selectedSkillId} onChange={(event) => setSelectedSkillId(event.target.value)}>
              {skills.length === 0 ? <option value="">未发现可用本地 skill</option> : null}
              {skills.map((skill) => (
                <option key={skill.id} value={skill.id}>
                  {skill.name} · {skill.sourceLabel}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="scenario">测试模式</label>
            <select id="scenario" value={scenario} onChange={(event) => setScenario(event.target.value as TestScenario)}>
              <option value="basic">快速试跑：短输出，先看握手和首字速度</option>
              <option value="complex">深度模拟：长输出，更接近真实任务</option>
            </select>
          </div>
        </div>

        {selectedSkill ? (
          <div className="skill-brief">
            <div>
              <strong>
                {selectedSkill.title} · {selectedSkill.sourceLabel}
              </strong>
              <p>{selectedSkill.description}</p>
            </div>
            {selectedSkill.headings.length > 0 ? <span>关键章节：{selectedSkill.headings.join(" / ")}</span> : null}
          </div>
        ) : null}

        <form className="form-grid form-grid-rich" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="baseUrl">Base URL</label>
            <input
              id="baseUrl"
              value={form.baseUrl}
              onChange={(event) => updateField("baseUrl", event.target.value)}
              placeholder="https://example.com/v1"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="apiKey">API Key</label>
            <input
              id="apiKey"
              type="password"
              value={form.apiKey}
              onChange={(event) => updateField("apiKey", event.target.value)}
              placeholder="sk-..."
              required
            />
          </div>
          <div className="field">
            <label htmlFor="testModelPreset">默认测试模型</label>
            <select
              id="testModelPreset"
              value={form.testModelPreset}
              onChange={(event) => updateField("testModelPreset", event.target.value as TestModelPreset)}
            >
              {testModelOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="customTestModel">自定义模型名</label>
            <input
              id="customTestModel"
              value={form.customTestModel}
              onChange={(event) => updateField("customTestModel", event.target.value)}
              placeholder="例如 claude-3-5-sonnet-20241022"
              disabled={form.testModelPreset !== "custom"}
            />
          </div>
          <div className="field full">
            <div className="info-strip">
              <span>当前保存后会默认用 {form.testModelPreset === "custom" ? form.customTestModel || "你的自定义模型" : testModelOptions.find((item) => item.value === form.testModelPreset)?.label} 去测试这个站点。</span>
            </div>
          </div>
          <div className="field full">
            <button className="button primary" type="submit" disabled={submitting}>
              {submitting ? "保存中..." : editingId ? "更新中转站" : "保存中转站"}
            </button>
            {editingId ? (
              <button
                className="button secondary"
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setForm(initialForm);
                }}
              >
                取消编辑
              </button>
            ) : null}
          </div>
        </form>

        <p className="footer-note">
          {message || `当前会读取本地 skill 描述，并按每个站点保存的默认模型发请求。默认内置模型是 ${defaultModelLabel}，也支持自定义。`}
        </p>
      </div>

      <div className="section-header">
        <h3>开始测试</h3>
        <p>下面每张卡片都会显示这个站点保存的默认测试模型。点单站测试时，就按该模型去跑。</p>
      </div>
      {speedBusy ? (
        <div className="busy-banner">
          <strong>{runningLabel}</strong>
          <div className="progress-meta">
            <span>{progressLabel}</span>
            <span>{Math.min(progressValue, 99)}%</span>
          </div>
          <div className="progress-track" aria-hidden="true">
            <div className="progress-fill" style={{ width: `${Math.min(progressValue, 99)}%` }} />
          </div>
        </div>
      ) : null}
      <div className="hero-actions" style={{ marginBottom: 16 }}>
        <button className="button primary" type="button" disabled={Boolean(speedBusy) || !selectedSkillId} onClick={() => void runBatch()}>
          {busyId === "speed-all" ? "全站测试中..." : "批量测试全部站点"}
        </button>
      </div>

      {loading ? (
        <div className="panel">
          <p className="muted">正在加载本地 skills 和中转站...</p>
        </div>
      ) : loadFailed ? (
        <div className="panel">
          <p className="muted">Skill 测试器加载失败，请刷新页面后重试。</p>
        </div>
      ) : stations.length === 0 ? (
        <div className="panel">
          <p className="muted">还没有中转站，先录入一个 Base URL、API Key 和默认测试模型。</p>
        </div>
      ) : (
        <div className="station-grid">
          {stations.map((station) => (
            <article className="station-card station-card-rich" key={station.id}>
              <header>
                <div>
                  <strong>{getStationLabel(station.baseUrl)}</strong>
                  <span className="muted">{station.baseUrl}</span>
                </div>
                <StatusPill status={station.status} />
              </header>
              <div className="station-card-topline">
                <span className="mini-tag">模型 {getStationModelLabel(station)}</span>
                <span className="mini-tag">Skill {station.speedMetrics?.skillName || "未测试"}</span>
              </div>
              <dl>
                <div>
                  <dt>最近结果</dt>
                  <dd>{station.lastTestOk ? "本次成功" : station.lastCheckedAt ? "本次失败" : "-"}</dd>
                </div>
                <div>
                  <dt>最后成功</dt>
                  <dd>{formatLocalTime(station.lastSucceededAt)}</dd>
                </div>
                <div>
                  <dt>首字 Token</dt>
                  <dd>{typeof station.speedMetrics?.firstTokenMs === "number" ? `${station.speedMetrics.firstTokenMs} ms` : "-"}</dd>
                </div>
                <div>
                  <dt>总耗时</dt>
                  <dd>{typeof station.speedMetrics?.totalMs === "number" ? `${station.speedMetrics.totalMs} ms` : "-"}</dd>
                </div>
                <div>
                  <dt>输出 Token</dt>
                  <dd>
                    {typeof station.speedMetrics?.outputTokens === "number"
                      ? `${station.speedMetrics.outputTokens}${station.speedMetrics.outputTokensEstimated ? " ~" : ""}`
                      : "-"}
                  </dd>
                </div>
                <div>
                  <dt>Token/s</dt>
                  <dd>{typeof station.speedMetrics?.tokensPerSecond === "number" ? station.speedMetrics.tokensPerSecond : "-"}</dd>
                </div>
                <div>
                  <dt>测试模式</dt>
                  <dd>{station.speedMetrics?.scenario === "complex" ? "深度模拟" : station.speedMetrics?.scenario === "basic" ? "快速试跑" : "-"}</dd>
                </div>
                <div>
                  <dt>API Key</dt>
                  <dd>{station.apiKeyPreview}</dd>
                </div>
              </dl>
              {!station.lastTestOk && station.lastSucceededAt ? (
                <p className="footer-note">当前指标保留自上一次成功测试，本次失败原因见下方。</p>
              ) : null}
              <p className="footer-note">{station.lastError || "暂无错误信息。"}</p>
              <div className="hero-actions">
                <button className="button secondary" type="button" onClick={() => startEdit(station)}>
                  编辑
                </button>
                <button
                  className="button primary"
                  type="button"
                  disabled={Boolean(speedBusy) || !selectedSkillId}
                  onClick={() => void runAction(station.id)}
                >
                  {busyId === `${station.id}:speed` ? "测试中..." : "测试这个站点"}
                </button>
                <button
                  className="button secondary"
                  type="button"
                  disabled={busyId === `delete:${station.id}`}
                  onClick={() => void deleteStation(station.id)}
                >
                  {busyId === `delete:${station.id}` ? "删除中..." : "删除"}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <div className="panel console-panel" style={{ marginTop: 24 }}>
        <div className="section-header">
          <h3>最近测试历史</h3>
          <p>这里能看到每次是拿哪个 Skill、哪个模型去跑的，方便回头比较。</p>
        </div>
        <div className="list">
          {logs.length === 0 ? (
            <div className="list-item">
              <strong>暂无历史</strong>
              <span className="muted">执行测试后，这里会出现记录。</span>
            </div>
          ) : (
            logs.map((log) => (
              <div className="list-item history-row" key={log.id}>
                <strong>{getStationLabel(log.stationName)}</strong>
                <span className="muted">
                  {log.success ? "成功" : "失败"} · {log.message} · Skill {log.skillName || "-"} · 模型 {log.model || "-"} · 模式{" "}
                  {log.scenario === "complex" ? "深度模拟" : "快速试跑"} · {new Date(log.createdAt).toLocaleString("zh-CN")}
                  {typeof log.firstTokenMs === "number" ? ` · 首字 ${log.firstTokenMs} ms` : ""}
                  {typeof log.latencyMs === "number" ? ` · 总耗时 ${log.latencyMs} ms` : ""}
                  {typeof log.outputTokens === "number" ? ` · 输出 ${log.outputTokens} tok` : ""}
                  {typeof log.tokensPerSecond === "number" ? ` · ${log.tokensPerSecond} tok/s` : ""}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </>
  );
}
