import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The CSVs are read at runtime, so a deployed build must be told to ship them.
  outputFileTracingIncludes: { "/*": ["./Shopify*.csv"] },
};

export default nextConfig;
