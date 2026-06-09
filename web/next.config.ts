import path from "path";
import type { NextConfig } from "next";

const API_TARGET = process.env.API_TARGET || "http://127.0.0.1:3021";

const nextConfig: NextConfig = {
  // Silences the "inferred your workspace root" warning by pinning tracing to
  // this app's own directory.
  outputFileTracingRoot: path.join(__dirname),

  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${API_TARGET}/api/:path*` },
      { source: "/socket.io/:path*", destination: `${API_TARGET}/socket.io/:path*` },
    ];
  },
};

export default nextConfig;
