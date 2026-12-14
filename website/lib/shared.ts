import { createGetUrl } from "fumadocs-core/source";

/** Path prefix of the deployment (empty locally, /opencode-apple-dev on GitHub Pages). */
export const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const appName = "opencode-apple-dev";
export const docsRoute = "/docs";
export const docsImageRoute = `${basePath}/og/docs`;

export const gitConfig = {
  user: "xirothedev",
  repo: "opencode-apple-dev",
  branch: "main",
};

const getImageUrl = createGetUrl(docsImageRoute);

export function getPageImageUrl(page: { slugs: string[]; locale?: string }) {
  const segments = [...page.slugs, "image.png"];

  return { segments, url: getImageUrl(segments, page.locale) };
}
