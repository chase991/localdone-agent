import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LocalDone Agent",
  description: "A local life planning and execution agent for weekend exploration."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
