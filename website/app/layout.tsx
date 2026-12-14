import { Provider } from "@/components/provider";
import "./global.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"
  ),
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
        <Provider>{children}</Provider>
      </body>
    </html>
  );
}
