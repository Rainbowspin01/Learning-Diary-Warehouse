import type { Metadata } from "next";
import "./globals.css";
import { DemoModeProvider } from "@/components/DemoModeContext";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "合同照妖镜 ContractLens — AI 普惠普法与公益避坑平台",
  description:
    "签字前照一照，让隐形霸王条款无处遁形。面向租房青年、应届求职者与灵活就业零工的多模态合同透视排雷与高情商谈判助手。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen bg-page font-sans text-ink-primary antialiased selection:bg-brand-soft selection:text-brand-primary">
        <DemoModeProvider>
          <Navbar />
          {children}
        </DemoModeProvider>
      </body>
    </html>
  );
}
