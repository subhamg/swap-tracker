import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  webpack: (config) => {
    // Polyfill optional deps used by debug/engine.io in SSR
    config.resolve.fallback = {
      ...(config.resolve.fallback || {}),
      ms: require.resolve('ms'),
    };
    return config;
  },
};

export default nextConfig;
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
};

export default nextConfig;
