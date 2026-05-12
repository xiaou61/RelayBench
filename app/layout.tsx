import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

export const metadata: Metadata = {
  title: "RelayBench",
  description: "接入本机 Codex skills，测试哪个中转站更适合真实工作流。",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>
        <SiteHeader />
        <main className="page shell">{children}</main>
      </body>
    </html>
  );
}
