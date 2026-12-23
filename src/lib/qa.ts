import { join } from "node:path";

export function qaPath(
  cwd: string,
  date: string,
  filename: string,
  qaDir?: string
): string {
  return join(qaDir ?? join(cwd, "docs", "qa"), date, filename);
}

export interface MontageInput {
  images: string[];
  output: string;
  columns?: number;
  width?: number;
}

export function buildMontageArgs(input: MontageInput): string[] {
  return [
    "montage",
    ...input.images,
    "-tile",
    String(input.columns ?? 4) + "x",
    "-geometry",
    String(input.width ?? 320) + "x+4+4",
    "-background",
    "#666666",
    input.output,
  ];
}
