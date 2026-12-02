import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**.canva.com" },
      { protocol: "https", hostname: "**.canva.cn" },
      { protocol: "https", hostname: "document-export.canva.com" },
    ],
  },
  serverExternalPackages: ["unpdf"],
};

export default nextConfig;
