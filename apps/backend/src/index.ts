import { buildApp } from './app.ts';
import { config } from './config.ts';
import { startIndexer } from './indexer.ts';

const app = await buildApp();

try {
  await app.listen({ port: config.port, host: config.host });
  app.log.info(`Proof of Impact API on http://${config.host}:${config.port}`);
  app.log.info(`chain: ${config.network} · contract: ${config.contractId || '(not deployed yet)'}`);
  if (config.contractId) startIndexer();
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
