import { cp, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod/mini";
import type { Cdp } from "./cdp";

const manifestSchema = z.looseObject({ host_permissions: z.array(z.string()) });

const pausedSchema = z.object({ requestId: z.string(), request: z.object({ url: z.string() }) });

export async function extensionAllowedOn(extension: string, urls: string[]): Promise<string> {
  const copy = await mkdtemp(join(tmpdir(), "lambe-bench-extension-"));
  const manifestFile = join(copy, "manifest.json");

  await cp(extension, copy, { recursive: true });

  const manifest = manifestSchema.parse(await Bun.file(manifestFile).json());
  const hosts = urls.map((url) => `${new URL(url).origin}/*`);

  await Bun.write(
    manifestFile,
    JSON.stringify({ ...manifest, host_permissions: [...manifest.host_permissions, ...hosts] }),
  );

  return copy;
}

export async function answerInPlaceOf(
  site: string,
  { cdp, tab }: { cdp: Cdp; tab: string },
  answer: (url: string) => Promise<Response>,
): Promise<void> {
  const fulfil = async (params: unknown): Promise<void> => {
    const { requestId, request } = pausedSchema.parse(params);
    const response = await answer(request.url);

    await cdp.send(
      "Fetch.fulfillRequest",
      {
        requestId,
        responseCode: response.status,
        responseHeaders: [
          { name: "Content-Type", value: response.headers.get("Content-Type") ?? "text/html" },
        ],
        body: Buffer.from(await response.arrayBuffer()).toString("base64"),
      },
      tab,
    );
  };

  cdp.on("Fetch.requestPaused", tab, (params) => {
    fulfil(params).catch((cause: unknown) => process.stderr.write(`${String(cause)}\n`));
  });
  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: `${new URL(site).origin}/*` }] }, tab);
}
