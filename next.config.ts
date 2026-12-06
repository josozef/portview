import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // The AI portfolio read loads its knowledge files from disk at request time.
  outputFileTracingIncludes: {
    "/dashboard": ["src/lib/insights/knowledge/*.md"],
    "/dashboard/*": ["src/lib/insights/knowledge/*.md"],
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
