import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Optional override so a production build can run beside a dev server
  // without both writing to .next (defaults to ".next").
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // A stray package-lock.json in the parent folder confuses root inference.
  outputFileTracingRoot: process.cwd(),
};

export default nextConfig;
