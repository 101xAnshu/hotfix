import { CatchScene, DiagnoseScene, MergeScene, PatchScene } from "./iso/scenes";
import { Container } from "./ui";

const PILLARS = [
  {
    n: "01",
    title: "Catch",
    body: "Errors from Vercel, Sentry, Docker or the CLI, grouped so one bug is one incident.",
    Art: CatchScene,
  },
  {
    n: "02",
    title: "Diagnose",
    body: "Reads the stack trace, the files it points at and recent commits, then names the cause.",
    Art: DiagnoseScene,
  },
  {
    n: "03",
    title: "Patch",
    body: "Writes the smallest fix and checks it applies cleanly to your branch before anything ships.",
    Art: PatchScene,
  },
  {
    n: "04",
    title: "Merge",
    body: "Opens a pull request and pings your phone. One tap squash-merges it.",
    Art: MergeScene,
  },
];

export function Pillars() {
  return (
    <section id="how" className="bg-white pt-16 pb-24">
      <Container>
        <ol className="grid grid-cols-2 gap-x-6 gap-y-14 lg:grid-cols-4">
          {PILLARS.map(({ n, title, body, Art }) => (
            <li key={n} className="flex flex-col items-center text-center">
              <h3 className="flex items-baseline gap-2 text-[15px] font-medium tracking-[-0.01em]">
                <span className="font-pixel text-[11px] text-faint">{n}</span>
                {title}
              </h3>
              <div className="mt-6 w-[148px] sm:w-[164px]">
                <Art />
              </div>
              <p className="mt-6 max-w-[230px] text-[13.5px] leading-relaxed text-pretty text-muted-foreground">
                {body}
              </p>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}
