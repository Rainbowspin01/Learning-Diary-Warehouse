import type { NextConfig } from "next";

/**
 * 后端地址只用于「服务端转发」：
 * - 本地开发：默认 localhost:8000，浏览器可用 NEXT_PUBLIC_API_BASE_URL 直连；
 * - 托管部署（如 TRAE）：由 BACKEND_INTERNAL_URL 指定 ECS 公网地址，浏览器始终只请求同源 /api；
 *   未注入该变量时生产环境回落到 ECS 公网地址，避免误指向 localhost 导致 502。
 */
const BACKEND_INTERNAL_URL =
  process.env.BACKEND_INTERNAL_URL ||
  (process.env.NODE_ENV === "production" ? "http://8.136.40.203" : "http://localhost:8000");

const nextConfig: NextConfig = {
  // 减小生产镜像体积，便于部署至比赛专用节点
  output: "standalone",
  images: {
    unoptimized: true,
  },
  async rewrites() {
    // 浏览器只访问同源路径，彻底消除 CORS 与 HTTPS 混合内容问题
    return [
      {
        source: "/api/:path*",
        destination: `${BACKEND_INTERNAL_URL}/api/:path*`,
      },
      {
        source: "/static/:path*",
        destination: `${BACKEND_INTERNAL_URL}/static/:path*`,
      },
    ];
  },
};

export default nextConfig;
