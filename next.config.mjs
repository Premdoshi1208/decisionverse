/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    serverComponentsExternalPackages: ['pg', 'pdf-parse'],
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
