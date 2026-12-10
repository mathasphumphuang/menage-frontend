import path from "path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // ระบุ root ของโปรเจกต์ให้ชัดเจน ป้องกัน Next.js ไปสับสนกับ lockfile อื่นในเครื่อง
  outputFileTracingRoot: path.join(__dirname),
};

export default nextConfig;
