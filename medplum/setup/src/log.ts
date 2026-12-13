/** Minimal stdout logging for the one-shot setup job (its user-facing output). */
export function log(message: string): void {
  process.stdout.write(`[setup] ${message}\n`);
}

export function fail(message: string, error?: unknown): never {
  const detail = error instanceof Error ? `: ${error.message}` : error ? `: ${String(error)}` : '';
  process.stderr.write(`[setup] FATAL ${message}${detail}\n`);
  process.exit(1);
}