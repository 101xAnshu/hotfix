import { IncidentReplay } from "./incident-replay";
import { PixelEdge } from "./iso/pixels";
import { Container, Cta, SectionHead } from "./ui";

export function ReplayBand() {
  return (
    <section id="replay" className="relative bg-white">
      <PixelEdge color="#f4f4f2" seed={8} />
      <div className="bg-[#f4f4f2] pt-16 pb-24">
        <Container>
          <SectionHead
            eyebrow="Live replay"
            title={
              <>
                Stack trace to pull request
                <br className="hidden sm:block" /> in about twenty seconds.
              </>
            }
            body="This is the real pipeline, replayed. Pick an incident and watch Hotfix read the code, name the cause and open the fix."
          >
            <div className="mt-2 flex gap-2.5">
              <Cta href="/signup" arrow>
                Try it on your app
              </Cta>
            </div>
          </SectionHead>
          <div className="ink mx-auto mt-14 max-w-[960px] shadow-[0_40px_80px_-40px_rgb(0_0_0/0.45),0_0_0_1px_rgb(0_0_0/0.08)]">
            <IncidentReplay />
          </div>
        </Container>
      </div>
    </section>
  );
}
