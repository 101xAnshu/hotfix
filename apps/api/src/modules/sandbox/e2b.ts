import { CommandExitError, Sandbox } from "e2b";
import { logger } from "../../lib/logger";
import {
  expandCommand,
  SANDBOX_TIMEOUT_MS,
  type SandboxResult,
  type SandboxRunInput,
  type SandboxRunner,
  type SandboxStep,
  tail,
} from "./runner";

const REPO = "/home/user/repo";

/**
 * A fresh E2B micro-VM per run, with the user's own E2B key.
 *  - Only the repo archive goes in: no Hotfix secrets, tokens or env vars.
 *  - Network is on for `install`, then cut before build and tests.
 *  - The VM is destroyed afterwards, whatever happens.
 */
export class E2BRunner implements SandboxRunner {
  readonly name = "E2B";
  constructor(private readonly apiKey: string) {}

  async run(input: SandboxRunInput): Promise<SandboxResult> {
    const started = Date.now();
    const deadline = started + SANDBOX_TIMEOUT_MS;
    const steps: SandboxStep[] = [];
    let sbx: Sandbox | null = null;
    try {
      sbx = await Sandbox.create({
        apiKey: this.apiKey,
        timeoutMs: SANDBOX_TIMEOUT_MS + 60_000,
        allowInternetAccess: true,
        metadata: { purpose: "hotfix-check" },
      });
      await sbx.files.write("/tmp/repo.tgz", input.tarball);
      await sbx.commands.run(
        `mkdir -p ${REPO} && tar xzf /tmp/repo.tgz -C ${REPO} --strip-components=1 && rm /tmp/repo.tgz`,
        { timeoutMs: 60_000 },
      );

      const plan: [SandboxStep["name"], string | null][] = [
        ["install", input.commands.install],
        ["build", input.commands.build],
        ["test", input.commands.test],
      ];
      let offline = false;
      for (const [name, raw] of plan) {
        if (!raw) continue;
        // Everything after install runs without network access.
        if (name !== "install" && !offline) {
          await sbx.updateNetwork({ denyOut: ["0.0.0.0/0"] });
          offline = true;
        }
        const command = expandCommand(raw, input.changedFiles);
        const timeoutMs = Math.max(5_000, deadline - Date.now());
        const t = Date.now();
        let exitCode: number | null;
        let output: string;
        try {
          const r = await sbx.commands.run(command, { cwd: REPO, timeoutMs, envs: { CI: "true" } });
          exitCode = r.exitCode;
          output = `${r.stdout}\n${r.stderr}`;
        } catch (err) {
          if (!(err instanceof CommandExitError)) throw err;
          exitCode = err.exitCode;
          output = `${err.stdout}\n${err.stderr}`;
        }
        steps.push({ name, command, exitCode, output: tail(output), ms: Date.now() - t });
        if (exitCode !== 0) return { status: "failed", steps, durationMs: Date.now() - started };
      }
      return { status: "passed", steps, durationMs: Date.now() - started };
    } catch (err) {
      logger.warn("sandbox run failed", { err });
      return {
        status: "error",
        steps,
        error: (err as Error).message?.slice(0, 300) ?? String(err),
        durationMs: Date.now() - started,
      };
    } finally {
      await sbx?.kill().catch(() => {});
    }
  }
}
