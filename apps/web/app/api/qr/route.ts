import QRCode from "qrcode";
import { siteUrl } from "@medstore/core";
import { staffRoute } from "@/lib/api";

/** PNG or SVG QR code for the pharmacy website (optionally a branch link). */
export const GET = staffRoute(null, async ({ ctx, req }) => {
  const branch = req.nextUrl.searchParams.get("branch");
  const code = branch && ctx.branches.some((b) => b.code === branch) ? branch : null;
  const url = siteUrl(ctx.tenantSlug, code ? `/b/${code}` : "/");
  const format = req.nextUrl.searchParams.get("format") === "svg" ? "svg" : "png";
  const download = Boolean(req.nextUrl.searchParams.get("download"));
  const fileBase = `${ctx.tenantSlug}${code ? "-" + code : ""}-qr`;

  if (format === "svg") {
    const svg = await QRCode.toString(url, { type: "svg", margin: 2, errorCorrectionLevel: "M" });
    return new Response(svg, {
      headers: {
        "content-type": "image/svg+xml; charset=utf-8",
        "cache-control": "private, no-cache",
        ...(download ? { "content-disposition": `attachment; filename="${fileBase}.svg"` } : {}),
      },
    });
  }

  const size = Math.min(2000, Math.max(200, Number(req.nextUrl.searchParams.get("size")) || 1000));
  const png = await QRCode.toBuffer(url, { type: "png", width: size, margin: 2, errorCorrectionLevel: "M" });
  return new Response(new Uint8Array(png), {
    headers: {
      "content-type": "image/png",
      "cache-control": "private, no-cache",
      ...(download ? { "content-disposition": `attachment; filename="${fileBase}.png"` } : {}),
    },
  });
});
