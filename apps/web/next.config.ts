import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['socket.io-client', 'engine.io-client', 'debug', 'ms'],

};

export default nextConfig;
