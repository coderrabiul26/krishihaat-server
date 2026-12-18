import "dotenv/config";
import { connectDB } from "../config/db";
import { env } from "../config/env";

async function test() {
  const safe = {
    MONGODB_URI: !!process.env.MONGODB_URI && !process.env.MONGODB_URI?.includes("REPLACE_WITH"),
    BETTER_AUTH_URL: !!process.env.BETTER_AUTH_URL,
    CLIENT_URL: !!process.env.CLIENT_URL,
    SERVER_URL: !!process.env.SERVER_URL,
  };
  console.log("ENV_PRESENCE=" + JSON.stringify(safe));
  if (!env.MONGODB_URI) {
    console.log("DB_STATUS=SKIPPED_NO_URI");
    process.exit(2);
  }
  await connectDB();
  console.log("DB_STATUS=CONNECTED");
  process.exit(0);
}

test().catch((err) => {
  console.error("DB_STATUS=ERROR");
  console.error(err instanceof Error ? err.message : "unknown error");
  process.exit(1);
});
