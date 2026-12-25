import { readJson, staffRoute } from "@/lib/api";
import { PresignBody, createUpload } from "@/lib/files";
import { rateLimit } from "@/lib/rate-limit";

const STAFF_PURPOSES = ["rx", "bill", "licence", "photo", "logo", "import"];

export const POST = staffRoute(null, async ({ ctx, req, tx }) => {
  rateLimit(`upload:${ctx.userId}`, 60, 30);
  const body = await readJson(req, PresignBody);
  return tx((t) => createUpload(t, ctx.tenantId, ctx.userId, body, STAFF_PURPOSES));
});
