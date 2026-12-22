import { join, normalize, resolve } from "node:path";

const PORT = 4173;

const ROOTS = [
  resolve(import.meta.dir, "../../../packages/translation/fixtures"),
  resolve(import.meta.dir, "../proof"),
  resolve(import.meta.dir, "bench/pages"),
];

const STRICT_CSP = "default-src 'self'; style-src 'self'; script-src 'self'; object-src 'none'";

const HEADERS: Record<string, HeadersInit> = {
  "strict-csp.html": { "Content-Security-Policy": STRICT_CSP },
};

function decoded(pathname: string): string | undefined {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return undefined;
  }
}

export async function findFixture(pathname: string): Promise<Response | undefined> {
  const path = decoded(pathname);

  if (path === undefined) return undefined;

  const relative = normalize(path).replace(/^([/\\]|\.\.)+/, "");

  for (const root of ROOTS) {
    const candidate = join(root, relative === "" ? "index.html" : relative);

    if (!candidate.startsWith(root)) continue;

    const file = Bun.file(candidate);

    if (await file.exists()) return new Response(file, { headers: HEADERS[relative] });
  }

  return undefined;
}

if (import.meta.main) {
  const server = Bun.serve({
    port: PORT,
    async fetch(request) {
      const found = await findFixture(new URL(request.url).pathname);

      return found ?? new Response("Not found", { status: 404 });
    },
  });

  process.stdout.write(`Fixtures on ${server.url.href}\n`);
}
