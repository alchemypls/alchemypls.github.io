import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
  // No Next.js dev badge in the corner (owner, 2026-12-09); build errors still show
  devIndicators: false,
  output: 'export',
  basePath: '',
  images: {
    unoptimized: true,
  },
  // Ensure GitHub Pages doesn't use Jekyll which would ignore files starting with underscore
  trailingSlash: true,
  // Disable the distDir option if it's set
  distDir: 'out',
};

export default nextConfig;
