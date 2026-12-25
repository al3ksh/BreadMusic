/** @type {import('next').NextConfig} */
const nextConfig = {
  turbopack: {
    root: process.cwd(),
  },
  outputFileTracingRoot: process.cwd(),
  allowedDevOrigins: ['127.0.0.1'],
  // The badge lies over the Activity's tabs and buttons; errors still show without it.
  devIndicators: false,
  experimental: {
    // Audio files have a route of their own that streams them; every other call is small.
    proxyClientMaxBodySize: '4mb',
  },
  async headers() {
    // Versioned with ?v= or never changed in place; a day is what a forgotten one may linger.
    const kept = [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }];
    return [
      { source: '/assets/:path*', headers: kept },
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), geolocation=(), microphone=()' },
        ],
      },
    ];
  },
  async rewrites() {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
    return {
      // Discord always opens the Activity at the root, with these three in the address.
      beforeFiles: [
        {
          source: '/',
          has: ['frame_id', 'instance_id', 'platform'].map((key) => ({ type: 'query', key })),
          destination: '/activity',
        },
      ],
      afterFiles: [],
      // After the routes in app/api, which would otherwise never be reached.
      fallback: [
        {
          source: '/api/:path*',
          destination: `${apiUrl}/api/:path*`,
        },
      ],
    };
  },
};

export default nextConfig;
