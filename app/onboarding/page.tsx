import Link from "next/link";

const onboardingQuestions = [
  {
    id: "goal",
    title: "你最想先解决什么？",
    description: "决定首页默认排序和重点预警。",
    options: ["速度优先", "余额优先", "稳定性优先", "综合比较"],
  },
  {
    id: "scale",
    title: "你要管理多少个中转站？",
    description: "决定默认用卡片还是表格视图。",
    options: ["1-3 个", "4-10 个", "10 个以上"],
  },
  {
    id: "models",
    title: "你最常用哪些模型？",
    description: "决定测速任务和模型列展示。",
    options: ["GPT 系", "Claude 系", "Gemini 系", "混合模型"],
  },
  {
    id: "balance",
    title: "你需要自动查余额吗？",
    description: "决定是否优先配置余额适配器。",
    options: ["全部自动", "部分自动", "先手动即可"],
  },
] as const;

export default function OnboardingPage() {
  return (
    <section className="section">
      <div className="section-header">
        <h3>问答式引导</h3>
        <p>这个页面对应你说的“问几个问题”，目的是让用户在第一次使用时自动生成适合自己的默认看板。</p>
      </div>

      <div className="question-grid">
        {onboardingQuestions.map((question, index) => (
          <article className="question-card" key={question.id}>
            <span className="badge">问题 {index + 1}</span>
            <h3 style={{ marginTop: 14 }}>{question.title}</h3>
            <p>{question.description}</p>
            <ul>
              {question.options.map((option) => (
                <li key={option}>{option}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>

      <div className="panel" style={{ marginTop: 24 }}>
        <div className="section-header">
          <h3>回答后的自动结果</h3>
          <p>后面接逻辑时，这里会根据回答生成默认首页配置。</p>
        </div>
        <div className="list">
          <div className="list-item">
            <strong>如果选择“速度优先”</strong>
            <span className="muted">首页默认按延迟排序，并突出平均延迟与首包速度。</span>
          </div>
          <div className="list-item">
            <strong>如果选择“余额优先”</strong>
            <span className="muted">首页默认展示余额告警卡片，并支持低余额阈值筛选。</span>
          </div>
          <div className="list-item">
            <strong>如果选择“综合比较”</strong>
            <span className="muted">首页展示综合评分列，同时显示成功率、余额和模型覆盖。</span>
          </div>
        </div>
        <div className="hero-actions" style={{ marginTop: 20 }}>
          <Link className="button primary" href="/">
            返回首页看原型
          </Link>
          <Link className="button secondary" href="/stations">
            去完善站点管理
          </Link>
        </div>
      </div>
    </section>
  );
}
