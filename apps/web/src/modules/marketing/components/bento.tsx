import { cn } from "@/lib/utils";
import {
  GroupScene,
  ModelsScene,
  PhoneScene,
  RootCauseScene,
  SelfHostScene,
  SourcesScene,
} from "./iso/scenes";
import { Container, SectionHead } from "./ui";

function Tile({
  title,
  body,
  children,
  className,
  artClassName,
  side = false,
}: {
  title: string;
  body: string;
  children: React.ReactNode;
  className?: string;
  artClassName?: string;
  side?: boolean;
}) {
  return (
    <div
      className={cn(
        "group relative flex overflow-hidden bg-[#f4f4f2]",
        side ? "flex-col sm:flex-row sm:items-center" : "flex-col",
        className,
      )}
    >
      <div className={cn("relative z-10 p-6", side && "sm:max-w-[300px] sm:self-start")}>
        <h3 className="text-[15px] font-medium tracking-[-0.01em]">{title}</h3>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-pretty text-muted-foreground">
          {body}
        </p>
      </div>
      <div
        className={cn(
          "flex flex-1 items-center justify-center px-6 pb-6",
          side && "sm:py-6",
          artClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}

export function Bento() {
  return (
    <section id="features" className="bg-white py-24">
      <Container>
        <SectionHead
          eyebrow="Features"
          title={
            <>
              Everything between
              <br className="hidden sm:block" /> the alert and the merge.
            </>
          }
          body="Hotfix does the boring middle of an incident so you only show up for the decision."
        />
        <div className="mt-14 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <Tile
            side
            className="lg:col-span-2"
            title="Every source, one inbox"
            body="Vercel log drains, Sentry webhooks, docker logs, the CLI or plain HTTP. If it prints a stack trace, Hotfix can read it."
          >
            <div className="w-full max-w-[400px]">
              <SourcesScene />
            </div>
          </Tile>
          <Tile
            title="Grouped, not spammed"
            body="Events are fingerprinted, so 214 crashes are one incident and one diagnosis."
          >
            <div className="w-full max-w-[260px]">
              <GroupScene />
            </div>
          </Tile>
          <Tile
            title="Root cause with receipts"
            body="Files read, suspect commit and a confidence score on every diagnosis."
          >
            <div className="w-full max-w-[270px]">
              <RootCauseScene />
            </div>
          </Tile>
          <Tile
            title="Bring your own model"
            body="Claude, GPT, OpenRouter or a local Ollama. Your key, encrypted on your server."
          >
            <div className="w-full max-w-[200px]">
              <ModelsScene />
            </div>
          </Tile>
          <Tile
            title="Merge from your phone"
            body="Telegram, Slack or Discord gets the diagnosis and a Merge button. No laptop at 3am."
          >
            <div className="w-full max-w-[220px]">
              <PhoneScene />
            </div>
          </Tile>
          <Tile
            side
            className="sm:col-span-2 lg:col-span-3"
            title="Self-host in one command"
            body="MIT licensed. API, worker and Postgres in one docker compose file, on a $5 VPS or your laptop. Nothing is sent to us."
          >
            <div className="flex w-full flex-col items-center gap-6 sm:flex-row sm:justify-end">
              <pre className="ink order-2 w-full max-w-[340px] overflow-x-auto p-4 font-mono text-[12.5px] leading-[1.75] sm:order-1">
                <span className="text-faint"># clone and start</span>
                {"\n"}
                <span className="text-[#3eeba3]">$</span> git clone …/hotfix
                {"\n"}
                <span className="text-[#3eeba3]">$</span> docker compose up -d
                {"\n"}
                <span className="text-faint">✓ api · worker · postgres</span>
              </pre>
              <div className="order-1 w-full max-w-[300px] sm:order-2">
                <SelfHostScene />
              </div>
            </div>
          </Tile>
        </div>
      </Container>
    </section>
  );
}
