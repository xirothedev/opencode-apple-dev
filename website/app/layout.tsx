import { RootProvider } from "fumadocs-ui/provider/next";
import "./global.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: {
    default: "opencode-apple-dev",
    template: "%s · opencode-apple-dev",
  },
  description:
    "Apple platform development for OpenCode agents: build, test, visual QA and performance with evidence.",
};

export default function Layout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="flex flex-col min-h-screen">
        <RootProvider>{children}</RootProvider>
      </body>
    </html>
  );
}
