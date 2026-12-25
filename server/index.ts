import { buildApp } from './app.js';

const instance = await buildApp();
const { app, config } = instance;

const shutdown = async () => {
  await instance.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

await app.listen({ port: config.port, host: config.host });
console.log(`Vision Board API & WS server listening on http://${config.host}:${config.port}`);
