import { drizzle } from "drizzle-orm/node-postgres";
import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";
import * as schema from "./schema";

// مجمّع اتصالات واحد يُعاد استخدامه (ويبقى عبر إعادة التحميل في وضع التطوير)
const globalForDb = globalThis as unknown as { pgPool?: Pool };

const isProd = process.env.NODE_ENV === "production";

export const pool =
  globalForDb.pgPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 10,
    // Neon يوقف القاعدة عند الخمول؛ أول اتصال بعدها قد يستغرق ثوانٍ، فنمهله أكثر في الإنتاج
    connectionTimeoutMillis: isProd ? 10_000 : 3_000,
    idleTimeoutMillis: 10_000,
  });

if (!isProd) globalForDb.pgPool = pool;

// على Vercel: يغلق الاتصالات الخاملة قبل تجميد الدالة حتى لا تتسرب اتصالات
// (لا يفعل شيئًا خارج Vercel)
attachDatabasePool(pool);

export const db = drizzle(pool, { schema });
