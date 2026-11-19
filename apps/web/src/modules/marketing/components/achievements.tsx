import { type IconName, PixelIcon } from "./pixel-icons";
import { Container, Eyebrow } from "./ui";

const ACHIEVEMENTS: { icon: IconName; title: string; body: string }[] = [
  {
    icon: "bed",
    title: "Slept through an outage",
    body: "The fix PR was open before anyone woke up.",
  },
  {
    icon: "chest",
    title: "214 errors, one incident",
    body: "Fingerprinting groups repeats, so a noisy bug is diagnosed once.",
  },
  {
    icon: "shield",
    title: "Never pushed to main",
    body: "Always a hotfix/ branch and a pull request. Your checks still decide.",
  },
  {
    icon: "key",
    title: "Brought your own key",
    body: "Claude, GPT, OpenRouter or Ollama. Keys are encrypted on your server.",
  },
  {
    icon: "house",
    title: "Self-hosted it",
    body: "MIT licensed. One docker compose up and nothing is sent to us.",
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
            <Eyebrow>Features</Eyebrow>
            <h2 className="mt-4 text-[34px] leading-[1.06] font-medium tracking-[-0.035em] text-balance sm:text-[44px]">
              Achievements you unlock in week one.
            </h2>
          </div>
          <p className="max-w-[340px] text-[15px] leading-relaxed text-muted-foreground">
            No grinding required. These come with the first incident Hotfix handles for you.
          </p>
        </div>
        <ul className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {ACHIEVEMENTS.map((a, i) => (
            <li
              key={a.title}
              className="ink px-shadow flex items-start gap-4 p-4 transition-transform duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5"
              style={{ transitionTimingFunction: "var(--ease-out)" }}
            >
              <span className="flex size-14 shrink-0 items-center justify-center bg-[#1b1b20] shadow-[inset_2px_2px_0_0_#000,inset_-2px_-2px_0_0_#2c2c33]">
                <PixelIcon name={a.icon} className="size-9" />
              </span>
              <div className="min-w-0">
                <div className="font-pixel text-[11px] tracking-wider text-faint uppercase">
                  Achievement {String(i + 1).padStart(2, "0")}
                </div>
                <div className="mt-1 font-pixel text-[15px] leading-tight text-[#ffd166]">
                  {a.title}
                </div>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{a.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
