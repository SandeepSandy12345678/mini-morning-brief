import { createApp } from "../src/app.js";
import { getPool } from "../src/db/pool.js";
import { PostgresMarketDataRepository } from "../src/db/repository.js";

// Serverless entrypoint for deploying apps/api directly to Vercel.
const repository = new PostgresMarketDataRepository(getPool());
const app = createApp(repository);

export default app;
