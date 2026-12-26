import { createApp } from "./app.js";
import { closePool, getPool } from "./db/pool.js";
import { PostgresMarketDataRepository } from "./db/repository.js";

const PORT = Number(process.env.PORT ?? "4000");

const repository = new PostgresMarketDataRepository(getPool());
const app = createApp(repository);

const server = app.listen(PORT, () => {
  console.log(`Mini Morning Brief API listening on http://localhost:${PORT}`);
});

async function shutdown(signal: string): Promise<void> {
  console.log(`Received ${signal}; closing HTTP server and database pool.`);
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
