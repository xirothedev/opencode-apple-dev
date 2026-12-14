import { source } from "@/lib/source";
import { createFromSource } from "fumadocs-core/search/server";

// Static export: pre-render the search index instead of serving requests.
export const revalidate = false;

export const { staticGET: GET } = createFromSource(source);
