import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // 苹果式产品官网风格：近白灰底 + 深墨文字 + 单暖橙强调
        cream: "#FAF7F2",
        applebg: "#F5F5F7",
        appledark: "#1D1D1F",
        applegray: "#86868B",
        primary: {
          DEFAULT: "#F97316",
          soft: "#FFF1E4",
        },
        mint: "#1D9E75",
        // 中国股市惯例：涨红跌绿，全局统一，禁止反转
        up: "#E24B4A",
        down: "#1D9E75",
      },
      borderRadius: {
        card: "20px",
      },
      boxShadow: {
        card: "0 8px 30px rgba(0,0,0,0.05)",
        cardhover: "0 18px 50px rgba(0,0,0,0.10)",
      },
      letterSpacing: {
        tight2: "-0.02em",
      },
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          "PingFang SC",
          "Hiragino Sans GB",
          "Microsoft YaHei",
          "sans-serif",
        ],
      },
    },
  },
  plugins: [],
};
export default config;
