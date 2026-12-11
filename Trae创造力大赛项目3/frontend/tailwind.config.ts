import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          primary: "var(--color-brand-primary)",
          hover: "var(--color-brand-hover)",
          soft: "var(--color-brand-soft)",
        },
        page: "var(--color-bg-page)",
        card: "var(--color-bg-card)",
        borderline: "var(--color-border)",
        ink: {
          primary: "var(--color-text-primary)",
          secondary: "var(--color-text-secondary)",
          muted: "var(--color-text-muted)",
        },
        risk: {
          high: "var(--color-risk-high)",
          "high-bg": "var(--color-risk-high-bg)",
          medium: "var(--color-risk-medium)",
          "medium-bg": "var(--color-risk-medium-bg)",
          safe: "var(--color-risk-safe)",
          "safe-bg": "var(--color-risk-safe-bg)",
          missing: "var(--color-risk-missing)",
          "missing-bg": "var(--color-risk-missing-bg)",
        },
      },
      fontFamily: {
        // 直接使用系统可用字体栈，避免引用未注入的 CSS 变量导致整条 font-family 失效
        sans: [
          "Inter",
          "PingFang SC",
          "Noto Sans SC",
          "Microsoft YaHei",
          "-apple-system",
          "sans-serif",
        ],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      borderRadius: {
        card: "16px",
        control: "10px",
      },
      boxShadow: {
        card: "0 1px 3px rgba(0, 0, 0, 0.04), 0 4px 16px rgba(27, 67, 50, 0.04)",
        "card-hover": "0 4px 12px rgba(0, 0, 0, 0.06), 0 8px 24px rgba(27, 67, 50, 0.08)",
        drawer: "-8px 0 32px rgba(17, 24, 39, 0.12)",
      },
    },
  },
  plugins: [],
};

export default config;
