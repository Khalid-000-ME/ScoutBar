/** @type {import('next').NextConfig} */
const nextConfig = {
  // The shared and agent packages ship TypeScript source rather than a build
  // step, so Next compiles them as part of the app.
  transpilePackages: ["@scout/shared"],
  // The Hedera SDK uses Node APIs and gRPC; it runs on the server unbundled.
  serverExternalPackages: ["@hashgraph/sdk", "@bloxchain/sdk", "@bloxchain/contracts"],
  reactStrictMode: true,
  // No Next.js badge in the corner while presenting from the dev server.
  devIndicators: false,

  // The shared package is ESM TypeScript source and imports its own modules
  // with explicit `.js` specifiers, which is what Node requires. Webpack has to
  // be told to look for the `.ts` file behind each of those, or every internal
  // import in that package fails to resolve.
  webpack(config) {
    config.resolve.extensionAlias = {
      ...config.resolve.extensionAlias,
      ".js": [".ts", ".tsx", ".js"],
    };
    return config;
  },
};

export default nextConfig;
