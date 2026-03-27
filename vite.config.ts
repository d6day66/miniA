import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const eastMoneyProxy = {
  changeOrigin: true,
  secure: true,
};

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    host: "0.0.0.0",
    port: 1420,
    strictPort: true,
    proxy: {
      "/api/em-search": {
        ...eastMoneyProxy,
        target: "https://searchapi.eastmoney.com",
        rewrite: (path) => path.replace(/^\/api\/em-search/, ""),
      },
      "/api/em-push2": {
        ...eastMoneyProxy,
        target: "https://push2.eastmoney.com",
        rewrite: (path) => path.replace(/^\/api\/em-push2/, ""),
      },
      "/api/em-push2-82": {
        ...eastMoneyProxy,
        target: "https://82.push2.eastmoney.com",
        rewrite: (path) => path.replace(/^\/api\/em-push2-82/, ""),
      },
      "/api/em-push2ex": {
        ...eastMoneyProxy,
        target: "https://push2ex.eastmoney.com",
        rewrite: (path) => path.replace(/^\/api\/em-push2ex/, ""),
      },
      "/api/em-push2his": {
        ...eastMoneyProxy,
        target: "https://push2his.eastmoney.com",
        rewrite: (path) => path.replace(/^\/api\/em-push2his/, ""),
      },
      "/api/em-datacenter": {
        ...eastMoneyProxy,
        target: "https://datacenter-web.eastmoney.com",
        rewrite: (path) => path.replace(/^\/api\/em-datacenter/, ""),
      },
    },
  },
});

