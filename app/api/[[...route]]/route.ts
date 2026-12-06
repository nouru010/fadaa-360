import { api } from "@/server/api";

// Hono يعمل مباشرة بواجهة Request/Response القياسية
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const handler = (req: Request) => api.fetch(req);

export const GET = handler;
export const POST = handler;
