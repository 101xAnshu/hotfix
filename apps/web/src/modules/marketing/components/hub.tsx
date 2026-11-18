import {
  type CheckIcon,
  CubeIcon,
  GitMergeIcon,
  GitPullRequestIcon,
  ListChecksIcon,
  MagnifyingGlassIcon,
  TerminalIcon,
  TriangleIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react/dist/ssr";
import { LogoMark } from "@/components/common/logo";
import { SectionLabel } from "@/components/common/section-label";
import { Section, SectionIntro } from "./frame";

const INPUTS = [
  { icon: TriangleIcon, name: "Vercel", detail: "Log drains" },
  { icon: WarningCircleIcon, name: "Sentry", detail: "Issue webhooks" },
  { icon: CubeIcon, name: "Docker", detail: "Piped container logs" },
  { icon: TerminalIcon, name: "CLI", detail: "Wrapped dev servers" },
];

const OUTPUTS = [
  { icon: MagnifyingGlassIcon, name: "Root cause", detail: "With file, line and suspect commit" },
  { icon: GitPullRequestIcon, name: "Pull request", detail: "One commit on a hotfix/* branch" },
  { icon: GitMergeIcon, name: "One-tap merge", detail: "From Telegram, Slack or Discord" },
  { icon: ListChecksIcon, name: "Manual steps", detail: "When it's config, not code" },
];

function Node({
  icon: Icon,
  name,
  detail,
  out,
}: {
  icon: typeof CheckIcon;
  name: string;
  detail: string;
  out?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 border border-border bg-card px-3.5 py-3">
      <span
        className={
          out
            ? "flex size-8 items-center justify-center bg-mint/10 text-mint"
            : "flex size-8 items-center justify-center bg-muted text-muted-foreground"
        }
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0">
        <div className="text-[13.5px] text-foreground">{name}</div>
        <div className="truncate text-xs text-muted-foreground">{detail}</div>
      </div>
    </div>
  );
}

/** Curved connectors from four inputs into the hub and out to four outputs. */
function Wires() {
  const ys = [12.5, 37.5, 62.5, 87.5];
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden
      className="absolute inset-0 hidden h-full w-full md:block"
    >
      {ys.map((y) => (
        <g key={y} fill="none" strokeWidth="1" vectorEffect="non-scaling-stroke">
          <path
            d={`M 26 ${y} C 38 ${y}, 38 50, 46 50`}
            style={{ stroke: "var(--border-strong)" }}
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={`M 54 50 C 62 50, 62 ${y}, 74 ${y}`}
            style={{ stroke: "var(--mint)", strokeOpacity: 0.45 }}
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={`M 26 ${y} C 38 ${y}, 38 50, 46 50`}
            pathLength="100"
            vectorEffect="non-scaling-stroke"
            className="wire-pulse"
            style={{ stroke: "var(--destructive)", animationDuration: `${2.4 + y / 40}s` }}
          />
        </g>
      ))}
    </svg>
  );
}

export function Hub() {
  return (
    <Section id="how" index="01">
      <div className="px-6 py-20 sm:px-12">
        <SectionIntro
          center
          label={<SectionLabel>How it connects</SectionLabel>}
          title="Your errors in,"
          muted="finished fixes out."
          description="Point any error source at Hotfix. It groups the noise, reads the code involved, and hands back something you can act on."
        />
        <div className="relative mt-14 grid items-center gap-4 md:grid-cols-[26%_1fr_26%]">
          <Wires />
          <div className="relative space-y-3">
            {INPUTS.map((n) => (
              <Node key={n.name} {...n} />
            ))}
          </div>
          <div className="relative flex justify-center py-6">
            <div className="flex size-24 items-center justify-center border border-mint/40 bg-background shadow-[0_0_60px_-10px_var(--mint)]">
              <LogoMark className="size-10" />
            </div>
          </div>
          <div className="relative space-y-3">
            {OUTPUTS.map((n) => (
              <Node key={n.name} {...n} out />
            ))}
          </div>
        </div>
      </div>
    </Section>
  );
}
