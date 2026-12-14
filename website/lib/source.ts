import { llms, loader } from "fumadocs-core/source";
import { basePath, docsRoute } from "./shared";
import { defineDocs } from "fumadocs-mdx/macro";
import { metaSchema, pageSchema } from "fumadocs-core/source/schema";

const docs = defineDocs({
  dir: "content/docs",
  docs: {
    schema: pageSchema,
  },
  meta: {
    schema: metaSchema,
  },
});

// See https://fumadocs.dev/docs/headless/source-api for more info
export const source = loader({
  baseUrl: docsRoute,
  source: docs.toFumadocsSource(),
});

export const docsLlms = llms(source, {
  // Static files are fetched from the deployment root, which includes basePath.
  renderUrl: (item) => `${basePath}${item.url}`,
  renderPage: async (page) => `# ${page.data.title} (${basePath}${page.url})

${await page.data.getText("processed")}`,
});
