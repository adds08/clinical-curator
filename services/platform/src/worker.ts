import { loadConfig } from './config';
import { createPool } from './db';

/**
 * Minimal background worker: polls the platform job queue and completes
 * placeholder jobs. Real interop/device jobs are enqueued here and can be
 * implemented module-by-module without changing the queue contract.
 */
async function main(): Promise<void> {
  const config = loadConfig();
  const pool = createPool(config.databaseUrl);
  let running = true;
  const stop = () => {
    running = false;
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);

  console.log('[worker] started');
  while (running) {
    try {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const job = await client.query<{ id: string; kind: string; payload: unknown }>(
          `SELECT id, kind, payload FROM platform_job
           WHERE status = 'queued'
           ORDER BY created_at
           FOR UPDATE SKIP LOCKED
           LIMIT 1`,
        );
        if (job.rows.length > 0) {
          const row = job.rows[0];
          await client.query(
            `UPDATE platform_job SET status = 'completed', result = $2, updated_at = now() WHERE id = $1`,
            [row.id, JSON.stringify({ processed: true, kind: row.kind })],
          );
          console.log(`[worker] completed job ${row.id} (${row.kind})`);
        }
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        console.error('[worker] job error', error);
      } finally {
        client.release();
      }
    } catch (error) {
      console.error('[worker] poll error', error);
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  await pool.end();
  console.log('[worker] stopped');
}

main().catch((error) => {
  console.error('worker failed', error);
  process.exit(1);
});
