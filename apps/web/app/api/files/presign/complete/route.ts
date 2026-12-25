import { z } from "zod";
import { readJson, staffRoute } from "@/lib/api";
import { completeUpload } from "@/lib/files";

export const POST = staffRoute(null, async ({ ctx, req, tx }) => {
  const { fileId } = await readJson(req, z.object({ fileId: z.string().uuid() }));
  return tx((t) => completeUpload(t, ctx.tenantId, fileId));
});
