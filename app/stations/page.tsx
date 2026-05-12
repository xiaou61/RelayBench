import { StationsManager } from "@/components/stations-manager";

export const dynamic = "force-dynamic";

export default function StationsPage() {
  return (
    <section className="section">
      <div className="section-header">
        <h3>Skill 测试器</h3>
        <p>选择你本机已有的 Codex skill，再用预设模型或自定义模型去比较哪些中转站更适合这个真实执行方式。</p>
      </div>
      <StationsManager />
    </section>
  );
}
