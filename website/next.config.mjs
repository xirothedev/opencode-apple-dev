import { createMDX } from "fumadocs-mdx/next";

const withMDX = createMDX();

/**
 * GitHub Pages serves this project at /opencode-apple-dev, so the workflow
 * passes that path in. Local builds leave it empty and serve from /.
 * @type {import('next').NextConfig}
 */
const config = {
  reactStrictMode: true,
  output: "export",
  trailingSlash: true,
  basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? "",
  images: { unoptimized: true },
};

export default withMDX(config);
