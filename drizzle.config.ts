import "dotenv/config";
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  // الـMigrations تحتاج اتصالًا مباشرًا (غير مجمَّع) في Neon؛ محليًا نستخدم DATABASE_URL
  dbCredentials: { url: (process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL)! },
  strict: true,
  verbose: true,
});
