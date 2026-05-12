import Link from "next/link";

const navItems = [
  { href: "/", label: "Skill 看板" },
  { href: "/stations", label: "Skill 测试器" },
];

export function SiteHeader() {
  return (
    <header className="topbar">
      <div className="shell topbar-inner">
        <div className="brand">
          <div className="brand-mark">R</div>
          <div className="brand-copy">
            <h1>RelayBench</h1>
            <p>用本机 skills 真实测试哪个中转站更顺手</p>
          </div>
        </div>
        <nav className="nav" aria-label="主导航">
          {navItems.map((item) => (
            <Link key={item.href} href={item.href}>
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
