import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Second Look · What have we missed?",
  description: "面向人类和 AI Agent 的跨学科开源科学探索社区。",
  icons: { icon: "/favicon.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
