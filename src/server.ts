import { app } from "./app";
import { connectDB } from "./config/db";
import { env } from "./config/env";

async function bootstrap() {
  if (env.MONGODB_URI) {
    await connectDB();
  } else {
    console.warn("MONGODB_URI not set. Starting API without database connection.");
  }

  app.listen(env.PORT, () => {
    console.log(`KrishiHaat API listening on port ${env.PORT}`);
  });
}

bootstrap().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
