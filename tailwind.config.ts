import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    extend: {
      colors: {
        ink: "#172033",
        mist: "#F5F7FB",
        signal: "#2563EB",
        coral: "#F9735B",
        leaf: "#16A34A"
      }
    }
  },
  plugins: []
};

export default config;
