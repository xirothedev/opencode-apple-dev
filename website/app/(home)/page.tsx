import Link from "next/link";

const install = "opencode plugin add opencode-apple-dev";

const features = [
  {
    title: "The full loop",
    body: "Discover, plan, implement, build, test, capture visual proof, profile performance and report - in that order.",
  },
  {
    title: "Evidence, not claims",
    body: "Every success claim needs an artifact: a test result, a log, a screenshot, a contact sheet or a profile.",
  },
  {
    title: "Fits the project",
    body: "Finds the Xcode project, Package.swift, build wrapper and QA directory at runtime. No per-project config.",
  },
  {
    title: "Light on the machine",
    body: "Builds and tests are serialized through one queue, so two Xcode jobs never fight for the host.",
  },
];

export default function HomePage() {
  return (
    <main className="flex flex-1 flex-col items-center px-6 py-16 text-center">
      <div className="max-w-3xl">
        <p className="mb-4 text-sm font-medium text-fd-muted-foreground">
          OpenCode plugin for iOS and macOS development
        </p>
        <h1 className="mb-6 text-4xl font-bold tracking-tight sm:text-5xl">
          Let the agent see your Apple app.
        </h1>
        <p className="mb-8 text-lg text-fd-muted-foreground">
          opencode-apple-dev gives an OpenCode agent the tools to build, run and
          inspect an Apple app: simulators, UI driving, screenshots, contact
          sheets, tests and performance evidence.
        </p>

        <pre className="mx-auto mb-8 w-fit max-w-full overflow-x-auto rounded-lg border border-fd-border bg-fd-secondary px-5 py-3 text-left text-sm">
          <code>{install}</code>
        </pre>

        <div className="mb-12 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/docs/quickstart"
            className="rounded-lg bg-fd-primary px-5 py-2.5 font-medium text-fd-primary-foreground"
          >
            Quick start
          </Link>
          <Link
            href="/docs/learn"
            className="rounded-lg border border-fd-border px-5 py-2.5 font-medium"
          >
            Learn the workflow
          </Link>
        </div>

        <div className="grid gap-4 text-left sm:grid-cols-2">
          {features.map((feature) => (
            <div
              key={feature.title}
              className="rounded-lg border border-fd-border bg-fd-card p-5"
            >
              <h2 className="mb-1 font-semibold">{feature.title}</h2>
              <p className="text-sm text-fd-muted-foreground">{feature.body}</p>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
