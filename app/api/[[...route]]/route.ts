import { api } from "@/server/api";

// Hono يعمل مباشرة بواجهة Request/Response القياسية (ويخدم Better Auth على /api/auth/*)
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const handler = (req: Request) => api.fetch(req);

export const GET = handler;
export const POST = handler;
export const PATCH = handler;
export const PUT = handler;
