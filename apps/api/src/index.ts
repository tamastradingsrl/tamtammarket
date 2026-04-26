import "dotenv/config";
import { buildServer } from "./server";

const PORT = parseInt(process.env.API_PORT ?? "3001", 10);
const HOST = process.env.API_HOST ?? "0.0.0.0";

async function main() {
  const app = await buildServer();

  try {
    await app.listen({ port: PORT, host: HOST });
    console.log(`TamTamMarket API running on http://${HOST}:${PORT}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

main();
