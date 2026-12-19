import { loadConfig } from './config';
import { createPool } from './db';
import { buildServer, initializeDatabase } from './server';

async function main(): Promise<void> {
  const config = loadConfig();
  const pool = createPool(config.databaseUrl);
  await initializeDatabase(pool, config);
  const app = await buildServer({ config, pool });
  const shutdown = async () => {
    await app.close();
    await pool.end();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  await app.listen({ port: config.port, host: config.host });
  app.log.info(`clinical-curator platform listening on ${config.host}:${config.port}`);
}

main().catch((error) => {
  console.error('platform failed to start', error);
  process.exit(1);
});
