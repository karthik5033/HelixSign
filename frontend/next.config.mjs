/** @type {import('next').NextConfig} */
function normalizeServiceUrl(raw, fallback) {
  const value = (raw || fallback).trim().replace(/\/+$/, '');
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) return value;
  return `https://${value}`;
}

const nextConfig = {
  reactStrictMode: false,
  webpack: (config, { dev }) => {
    if (dev) {
      // Prevent Windows NTFS file-locking race conditions on temporary build manifests
      config.watchOptions = {
        aggregateTimeout: 300,
        poll: false,
      };
    }
    return config;
  },
  async rewrites() {
    if (process.env.VERCEL && !process.env.BACKEND_API_URL) {
      console.warn(
        '[helixsign] BACKEND_API_URL is not set on Vercel; /api/* rewrites will fall back to http://localhost:3001 and fail.',
      );
    }

    const backendUrl = normalizeServiceUrl(process.env.BACKEND_API_URL, 'http://localhost:3001');
    const rules = [
      {
        source: '/api/:path*',
        destination: `${backendUrl}/api/:path*`,
      },
    ];

    const mlRaw = process.env.ML_SERVICE_URL?.trim();
    if (mlRaw || !process.env.VERCEL) {
      const mlUrl = normalizeServiceUrl(mlRaw, 'http://127.0.0.1:8000');
      rules.push({
        source: '/ml/:path*',
        destination: `${mlUrl}/ml/:path*`,
      });
    }

    return rules;
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "recharts", "framer-motion"],
  },
};

export default nextConfig;
