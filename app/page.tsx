import Link from "next/link";
import { readLocalSkills } from "@/lib/local-skills";
import { StatusPill } from "@/components/status-pill";
import { getStationLabel } from "@/lib/relay";
import { readStations } from "@/lib/storage";
import { getDefaultTestModelLabel } from "@/lib/test-models";
import { RankingRow, Station } from "@/lib/types";

export const dynamic = "force-dynamic";

function average(values: number[]) {
  return values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : 0;
}

function getDashboardSummary(stations: Station[]) {
  const onlineCount = stations.filter((station) => station.status !== "critical").length;
  const totalMsList = stations
    .map((station) => station.avgLatencyMs)
    .filter((value): value is number => typeof value === "number");
  const firstTokenList = stations
    .map((station) => station.speedMetrics?.firstTokenMs)
    .filter((value): value is number => typeof value === "number");

  return {
    stationCount: stations.length,
    onlineCount,
    averageLatencyMs: average(totalMsList),
    averageFirstTokenMs: average(firstTokenList),
  };
}

function getRankings(stations: Station[]): RankingRow[] {
  return stations
    .map((station) => {
      const totalMs = station.avgLatencyMs ?? 0;
      const firstTokenMs = station.speedMetrics?.firstTokenMs ?? 0;
      const firstTokenScore = firstTokenMs ? Math.max(0, 100 - firstTokenMs / 40) : 20;
      const totalScore = totalMs ? Math.max(0, 100 - totalMs / 80) : 20;
      const successScore = typeof station.successRate === "number" ? station.successRate : 0;
      const score = Math.round(firstTokenScore * 0.45 + totalScore * 0.3 + successScore * 0.25);

      return {
        rank: 0,
        stationId: station.id,
        stationName: getStationLabel(station.baseUrl),
        avgLatencyMs: totalMs,
        firstTokenMs,
        successRate: station.successRate ?? 0,
        status: station.status,
        score,
        model: station.speedMetrics?.model,
        scenario: station.speedMetrics?.scenario,
        skillName: station.speedMetrics?.skillName,
        tokensPerSecond: station.speedMetrics?.tokensPerSecond ?? null,
      };
    })
    .sort((a, b) => b.score - a.score)
    .map((row, index) => ({
      ...row,
      rank: index + 1,
    }));
}

export default async function HomePage() {
  const defaultModelLabel = getDefaultTestModelLabel();
  const stations = await readStations();
  const skills = await readLocalSkills();
  const summary = getDashboardSummary(stations);
  const rankings = getRankings(stations);
  const codexSkills = skills.filter((skill) => skill.source === "codex").length;
  const agentSkills = skills.filter((skill) => skill.source === "agents").length;

  return (
    <>
      <section className="hero">
        <div className="hero-card">
          <span className="badge">本机 Skill 驱动测试</span>
          <h2>用本地 Codex skills 去测，哪个中转站真的更适合干活。</h2>
          <p>现在不是只发一条通用测速文本，而是把你本机的 SKILL.md 描述接进来，再按站点保存的默认模型发请求。默认推荐从 {defaultModelLabel} 开始，更接近真实任务执行。</p>
          <div className="hero-actions">
            <Link className="button primary" href="/stations">
              打开 Skill 测试器
            </Link>
          </div>
        </div>
        <aside className="hero-side hero-card">
          <div>
            <h3>接入情况</h3>
            <p>已读取本机 skills 后，再去请求 `/models` 和 `/chat/completions`，看每个中转站面对真实 skill 语境时的表现。</p>
          </div>
          <div className="tag-row">
            <span className="badge">本地 Skills {skills.length}</span>
            <span className="badge">Codex {codexSkills}</span>
            <span className="badge">Agents {agentSkills}</span>
            <span className="badge">默认模型 {defaultModelLabel}</span>
          </div>
        </aside>
      </section>

      <section className="stats-grid section">
        <article className="metric-card">
          <span className="muted">本地 Skill 数</span>
          <strong>{skills.length}</strong>
        </article>
        <article className="metric-card">
          <span className="muted">中转站总数</span>
          <strong>{summary.stationCount}</strong>
        </article>
        <article className="metric-card">
          <span className="muted">可测中转站</span>
          <strong>{summary.onlineCount}</strong>
        </article>
        <article className="metric-card">
          <span className="muted">平均首字</span>
          <strong>{summary.averageFirstTokenMs ? `${summary.averageFirstTokenMs} ms` : "-"}</strong>
        </article>
        <article className="metric-card">
          <span className="muted">平均总耗时</span>
          <strong>{summary.averageLatencyMs ? `${summary.averageLatencyMs} ms` : "-"}</strong>
        </article>
      </section>

      <section className="section">
        <div className="section-header">
          <h3>最近 Skill 测试排名</h3>
          <p>优先看首字 token，其次看总耗时和成功率。当前显示的是各站点最近一次 Skill 测试结果。</p>
        </div>
        {rankings.length === 0 ? (
          <div className="panel">
            <p className="muted">还没有中转站，先去录入并选择一个本地 skill 开始测试。</p>
          </div>
        ) : (
          <div className="panel table-wrap">
            <table>
              <thead>
                <tr>
                  <th>排名</th>
                  <th>站点</th>
                  <th>Skill</th>
                  <th>模型</th>
                  <th>模式</th>
                  <th>状态</th>
                  <th>首字 Token</th>
                  <th>总耗时</th>
                  <th>Token/s</th>
                  <th>评分</th>
                </tr>
              </thead>
              <tbody>
                {rankings.map((row) => (
                  <tr key={row.stationId}>
                    <td>#{row.rank}</td>
                    <td>{row.stationName}</td>
                    <td>{row.skillName || "-"}</td>
                    <td>{row.model || "-"}</td>
                    <td>{row.scenario === "complex" ? "深度模拟" : row.scenario === "basic" ? "快速试跑" : "-"}</td>
                    <td>
                      <StatusPill status={row.status} />
                    </td>
                    <td>{row.firstTokenMs ? `${row.firstTokenMs} ms` : "-"}</td>
                    <td>{row.avgLatencyMs ? `${row.avgLatencyMs} ms` : "-"}</td>
                    <td>{typeof row.tokensPerSecond === "number" ? row.tokensPerSecond : "-"}</td>
                    <td>{row.score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
