import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false,
  devIndicators: false,
  // The dev server is often reached over the LAN or by IP rather than by name.
  allowedDevOrigins: ["localhost", "127.0.0.1", "*.local"],
};

export default nextConfig;
