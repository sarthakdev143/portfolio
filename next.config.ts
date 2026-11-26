import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The app's root is this folder, wherever it's checked out (a git worktree nests a
  // second lockfile above it, and Turbopack would otherwise guess the outer one).
  turbopack: { root: path.join(__dirname) },
};

export default nextConfig;
