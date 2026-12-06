/** @type {import('next').NextConfig} */
const nextConfig = {
  // The shared and agent packages ship TypeScript source rather than a build
  // step, so Next compiles them as part of the app.
  transpilePackages: ["@scout/shared"],
  // The Hedera SDK uses Node APIs and gRPC; it runs on the server unbundled.
  serverExternalPackages: ["@hashgraph/sdk", "@bloxchain/sdk", "@bloxchain/contracts"],
  reactStrictMode: true,

  // The shared package is ESM TypeScript source and imports its own modules
  // with explicit `.js` specifiers, which is what Node requires. Webpack has to
  // be told to look for the `.ts` file behind each of those, or every internal
  // import in that package fails to resolve.
  webpack(config, { isServer, webpack }) {
    config.resolve.extensionAlias = {
      ...config.resolve.extensionAlias,
      ".js": [".ts", ".tsx", ".js"],
    };
    // Particle's auth packages pull in an AWS credentials library that imports
    // Node built-ins. None of it runs in the browser; resolve them to nothing there.
    if (!isServer) {
      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(/^node:/, (resource) => {
          resource.request = resource.request.replace(/^node:/, "");
        }),
      );
      config.resolve.fallback = {
        ...config.resolve.fallback,
        child_process: false,
        fs: false,
        "fs/promises": false,
        os: false,
        path: false,
        net: false,
        tls: false,
        http: false,
        https: false,
        http2: false,
        zlib: false,
        stream: false,
        crypto: false,
        url: false,
        util: false,
        buffer: false,
        process: false,
      };
    }
    return config;
  },
};

export default nextConfig;
