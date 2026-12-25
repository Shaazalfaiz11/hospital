import { getStaff } from "@/lib/session";
import { bus } from "@/lib/sse-bus";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Server-sent events for the signed-in user's pharmacy and branch. */
export async function GET(req: Request) {
  const staff = await getStaff();
  if (!staff) return new Response("Unauthorized", { status: 401 });
  const enc = new TextEncoder();
  let cleaned = false;
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const send = (chunk: string) => {
        try {
          controller.enqueue(enc.encode(chunk));
        } catch {
          cleanup();
        }
      };
      send("retry: 3000\n\n");
      const unsubscribe = bus.subscribe((ev) => {
        if (ev.tenantId !== staff.tenantId) return;
        if (ev.branchId && ev.branchId !== staff.branchId) return;
        send(`event: app\ndata: ${JSON.stringify({ type: ev.type, id: ev.id, data: ev.data ?? {} })}\n\n`);
      });
      const heartbeat = setInterval(() => send(": ping\n\n"), 25_000);
      const onAbort = () => cleanup();
      cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        clearInterval(heartbeat);
        unsubscribe();
        req.signal.removeEventListener("abort", onAbort);
        try {
          controller.close();
        } catch {}
      };
      req.signal.addEventListener("abort", onAbort, { once: true });
    },
    cancel() {
      cleanup();
    },
  });
  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
