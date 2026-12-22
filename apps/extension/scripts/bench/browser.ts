import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod/mini";
import { Cdp } from "./cdp";

const BRAVE_BINARY = "/opt/brave-bin/brave";

const START_TIMEOUT_MS = 20_000;

const POLL_MS = 50;

const targetsSchema = z.object({
  targetInfos: z.array(z.object({ targetId: z.string(), type: z.string(), url: z.string() })),
});

const attachedSchema = z.object({ sessionId: z.string() });

const createdSchema = z.object({ targetId: z.string() });

type Target = z.infer<typeof targetsSchema>["targetInfos"][number];

export async function until<T>(
  attempt: () => Promise<T | undefined>,
  timeoutMs: number,
  what: string,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const found = await attempt();

    if (found !== undefined) return found;

    await Bun.sleep(POLL_MS);
  }

  throw new Error(`Timed out after ${timeoutMs} ms waiting for ${what}.`);
}

function browserBinary(): string {
  const chosen = process.env.BRAVE_PATH;

  if (chosen) return chosen;

  return existsSync(BRAVE_BINARY) ? BRAVE_BINARY : "chromium";
}

export interface Browser {
  cdp: Cdp;
  attach(match: (target: Target) => boolean, what: string): Promise<string>;
  openTab(): Promise<string>;
  closeTarget(match: (target: Target) => boolean, what: string): Promise<void>;
  close(): Promise<void>;
}

export async function launchBrowser(extension: string): Promise<Browser> {
  const profile = await mkdtemp(join(tmpdir(), "lambe-bench-"));
  const child = Bun.spawn(
    [
      browserBinary(),
      "--headless=new",
      "--mute-audio",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      `--load-extension=${extension}`,
      "--no-first-run",
      "--window-size=1440,900",
      "--hide-scrollbars",
      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
      "about:blank",
    ],
    { stdout: "ignore", stderr: "ignore", env: { ...process.env, XDG_CONFIG_HOME: profile } },
  );

  const stop = async (): Promise<void> => {
    child.kill();
    await child.exited;
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  };

  try {
    const endpoint = await until(
      async () => {
        const file = Bun.file(join(profile, "DevToolsActivePort"));

        if (!(await file.exists())) return undefined;

        const [port, path] = (await file.text()).split("\n");

        return port && path ? `ws://127.0.0.1:${port}${path}` : undefined;
      },
      START_TIMEOUT_MS,
      "the browser to open its debugging port",
    );
    const cdp = await Cdp.connect(endpoint);
    const find = (match: (target: Target) => boolean, what: string): Promise<Target> =>
      until(
        async () =>
          targetsSchema.parse(await cdp.send("Target.getTargets")).targetInfos.find(match),
        START_TIMEOUT_MS,
        what,
      );
    const attachTo = async (targetId: string): Promise<string> => {
      const reply = await cdp.send("Target.attachToTarget", { targetId, flatten: true });

      return attachedSchema.parse(reply).sessionId;
    };

    return {
      cdp,
      attach: async (match, what) => attachTo((await find(match, what)).targetId),
      openTab: async () => {
        const reply = await cdp.send("Target.createTarget", { url: "about:blank" });

        return attachTo(createdSchema.parse(reply).targetId);
      },
      closeTarget: async (match, what) => {
        const { targetId } = await find(match, what);

        await cdp.send("Target.closeTarget", { targetId });
      },
      close: async () => {
        cdp.close();
        await stop();
      },
    };
  } catch (cause) {
    await stop();

    throw cause;
  }
}
