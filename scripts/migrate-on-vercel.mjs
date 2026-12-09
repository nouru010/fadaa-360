// يُشغَّل قبل next build: على Vercel فقط يطبّق Migrations المعلّقة على قاعدة Neon
// (باتصال DATABASE_URL_UNPOOLED من إعدادات المشروع). محليًا لا يفعل شيئًا —
// استخدم npm run db:migrate يدويًا. فشل الـMigration يوقف النشر بدل نشر كود لا يطابق القاعدة.
import { execSync } from "node:child_process";

if (!process.env.VERCEL) process.exit(0);
console.log("▶ drizzle-kit migrate (Vercel build)");
execSync("npx drizzle-kit migrate", { stdio: "inherit" });
