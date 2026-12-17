/** @type {import('next').NextConfig} */
const nextConfig = {
  // 生产自驱动 tick（部署环境无外部 cron 时，游戏时间仍会自动推进）
  experimental: {
    instrumentationHook: true,
  },
};

export default nextConfig;
