import type { NextConfig } from "next";

/** 容器内后端地址；本地开发缺省回落到 8000 端口的 FastAPI */
const BACKEND_INTERNAL_URL =
  process.env.BACKEND_INTERNAL_URL || "http://localhost:8000";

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
