import { config } from "./config.js";
import { scrape } from "./scrape.js";
import { processAll } from "./process.js";

async function main(): Promise<void> {
  const query = process.argv[2] ?? config.query;
  const count = Number(process.argv[3] ?? config.count);

  console.log(`[run] query="${query}" count=${count}`);
  await scrape(query, count);
  await processAll();
  console.log(`[run] done — output at ${config.outputDir}`);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
