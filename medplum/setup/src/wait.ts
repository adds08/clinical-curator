import { fail, log } from './log';

/** Poll the server health endpoint until it reports ok, or time out. */
export async function waitForServer(baseUrl: string, timeoutMs = 600_000): Promise<void> {
  const url = `${baseUrl.replace(/\/$/, '')}/healthcheck`;
  const deadline = Date.now() + timeoutMs;
  let attempt = 0;
  for (;;) {
    attempt += 1;
    try {
      const response = await fetch(url);
      const body = (await response.json()) as { ok?: boolean };
      if (response.ok && body.ok !== false) {
        log(`server healthy after ${attempt} probe(s)`);
        return;
      }
    } catch {
      // Server not up yet; keep polling.
    }
    if (Date.now() > deadline) {
      fail(`server did not become healthy at ${url} within ${timeoutMs / 1000}s`);
    }
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
}