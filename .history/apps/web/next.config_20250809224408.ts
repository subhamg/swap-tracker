import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  webpack: (config) => {
    config.resolve.fallback = {
      ...(config.resolve.fallback || {}),
      ms: require.resolve('ms'),
    };
    return config;
  },
};

export default nextConfig;
