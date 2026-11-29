import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The app's root is this folder, wherever it's checked out (a git worktree nests a
  // second lockfile above it, and Turbopack would otherwise guess the outer one).
  turbopack: { root: path.join(__dirname) },
  // The browser's protective headers on every response. No script policy (the pages boot
  // with small inline scripts and load Google's tag); these only stop the site being
  // framed by another, MIME sniffing, plugins and <base> rewriting, trim the referrer
  // sent to other sites, and turn off device features the site never uses.
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
