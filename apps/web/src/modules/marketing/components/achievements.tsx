import { type IconName, PixelIcon } from "./pixel-icons";
import { Container } from "./ui";

const ACHIEVEMENTS: { icon: IconName; title: string; body: string }[] = [
  {
    icon: "bed",
    title: "Slept through an outage",
    body: "The fix PR was ready before anyone woke up.",
  },
  {
    icon: "chest",
    title: "214 errors, one incident",
    body: "Repeat errors are grouped, so a noisy bug is diagnosed once.",
  },
  {
    icon: "shield",
    title: "Never pushed to main",
    body: "Every fix goes to a hotfix/ branch and a pull request. Your checks decide.",
  },
  {
    icon: "key",
    title: "Brought your own key",
    body: "Claude, GPT, OpenRouter or Ollama. Keys are encrypted on your server.",
  },
  {
    icon: "house",
    title: "Self-hosted it",
    body: "MIT licensed. One docker compose up, and nothing is sent to us.",
  },
  {
    icon: "phone",
    title: "Merged from bed",
    body: "Signed Merge buttons in Telegram, Slack and Discord.",
  },
];

export function Achievements() {
  return (
    <section id="features" className="bg-white py-28">
      <Container>
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-[520px]">
            <h2 className="text-[34px] leading-[1.06] font-medium tracking-[-0.035em] text-balance sm:text-[44px]">
              Everything you need to fix production safely.
            </h2>
          </div>
          <p className="max-w-[340px] text-[15px] leading-relaxed text-muted-foreground">
            Built for teams who want fewer pages, not surprise pushes to main.
          </p>
        </div>
        <ul className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {ACHIEVEMENTS.map((a) => (
            <li
              key={a.title}
              className="px-card flex h-full items-start gap-4 p-5 transition-transform duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5"
              style={{ transitionTimingFunction: "var(--ease-out)" }}
            >
              <span className="px-slot flex size-14 shrink-0 items-center justify-center">
                <PixelIcon name={a.icon} className="size-9" />
              </span>
              <div className="min-w-0">
                <div className="font-pixel text-[11px] tracking-wider text-[#b86e00] uppercase">
                  Achievement unlocked
                </div>
                <div className="mt-1.5 text-[16px] leading-snug font-medium tracking-[-0.01em] text-foreground">
                  {a.title}
                </div>
                <p className="mt-1 text-[14px] leading-relaxed text-muted-foreground">{a.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
