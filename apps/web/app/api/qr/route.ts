import { deflateSync } from "node:zlib";
import QRCode from "qrcode";
import { siteUrl, storage } from "@medstore/core";
import { one, sql } from "@medstore/db";
import { staffRoute } from "@/lib/api";

function parseHexRgb(hex: string): [number, number, number] {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return [6, 122, 62];
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function inRoundedRect(x: number, y: number, x0: number, y0: number, x1: number, y1: number, r: number): boolean {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function renderQrSvg(url: string, brandHex: string, logoDataUri?: string | null): string {
  const qr = QRCode.create(url, { errorCorrectionLevel: "H" });
  const n = qr.modules.size;
  const margin = 2;
  const total = n + margin * 2;
  const parts: string[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.modules.get(r, c)) parts.push(`M${c + margin},${r + margin}h1v1h-1z`);
    }
  }
  const center = total / 2;
  const badge = total * 0.26;
  const inner = total * 0.21;
  const armLen = inner * 0.62;
  const armThick = inner * 0.22;
  const badgeX = (center - badge / 2).toFixed(2);
  const badgeY = (center - badge / 2).toFixed(2);
  const badgeR = (badge * 0.22).toFixed(2);
  const innerX = (center - inner / 2).toFixed(2);
  const innerY = (center - inner / 2).toFixed(2);
  const innerR = (inner * 0.18).toFixed(2);

  const centerMarkup = logoDataUri
    ? [
        `<defs><clipPath id="qr-logo-clip"><rect x="${innerX}" y="${innerY}" width="${inner.toFixed(2)}" height="${inner.toFixed(2)}" rx="${innerR}"/></clipPath></defs>`,
        `<g shape-rendering="geometricPrecision">`,
        `<rect x="${badgeX}" y="${badgeY}" width="${badge.toFixed(2)}" height="${badge.toFixed(2)}" rx="${badgeR}" fill="#ffffff" stroke="#e2e8f0" stroke-width="${(total * 0.008).toFixed(2)}"/>`,
        `<image href="${logoDataUri}" x="${innerX}" y="${innerY}" width="${inner.toFixed(2)}" height="${inner.toFixed(2)}" preserveAspectRatio="xMidYMid meet" clip-path="url(#qr-logo-clip)"/>`,
        `</g>`,
      ].join("")
    : [
        `<g shape-rendering="geometricPrecision">`,
        `<rect x="${badgeX}" y="${badgeY}" width="${badge.toFixed(2)}" height="${badge.toFixed(2)}" rx="${badgeR}" fill="#ffffff" stroke="#e2e8f0" stroke-width="${(total * 0.008).toFixed(2)}"/>`,
        `<rect x="${innerX}" y="${innerY}" width="${inner.toFixed(2)}" height="${inner.toFixed(2)}" rx="${innerR}" fill="${brandHex}"/>`,
        `<rect x="${(center - armThick / 2).toFixed(2)}" y="${(center - armLen / 2).toFixed(2)}" width="${armThick.toFixed(2)}" height="${armLen.toFixed(2)}" rx="${(armThick * 0.18).toFixed(2)}" fill="#ffffff"/>`,
        `<rect x="${(center - armLen / 2).toFixed(2)}" y="${(center - armThick / 2).toFixed(2)}" width="${armLen.toFixed(2)}" height="${armThick.toFixed(2)}" rx="${(armThick * 0.18).toFixed(2)}" fill="#ffffff"/>`,
        `</g>`,
      ].join("");

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges">`,
    `<rect width="${total}" height="${total}" fill="#ffffff"/>`,
    `<path d="${parts.join("")}" fill="#0f172a"/>`,
    centerMarkup,
    `</svg>`,
  ].join("");
}

/** Pure Node.js PNG renderer (zero sharp/native deps) with centered medical banner logo. */
function renderQrPng(url: string, size: number, brandHex: string): Buffer {
  const qr = QRCode.create(url, { errorCorrectionLevel: "H" });
  const n = qr.modules.size;
  const margin = 2;
  const total = n + margin * 2;
  const px = size;
  const scale = px / total;
  const [br, bg, bb] = parseHexRgb(brandHex);

  const center = px / 2;
  const badgeHalf = (px * 0.24) / 2;
  const badgeR = px * 0.24 * 0.22;
  const borderPad = Math.max(2, Math.round(px * 0.008));
  const innerHalf = (px * 0.185) / 2;
  const innerR = px * 0.185 * 0.22;
  const armHalfLen = (px * 0.185 * 0.62) / 2;
  const armHalfThick = (px * 0.185 * 0.22) / 2;

  const stride = 1 + px * 3;
  const raw = Buffer.alloc(stride * px);

  for (let y = 0; y < px; y++) {
    const rowOff = y * stride;
    raw[rowOff] = 0; // filter: None
    const mr = Math.floor(y / scale) - margin;
    for (let x = 0; x < px; x++) {
      let r = 255;
      let g = 255;
      let b = 255;

      const mc = Math.floor(x / scale) - margin;
      if (mr >= 0 && mr < n && mc >= 0 && mc < n && qr.modules.get(mr, mc)) {
        r = 15;
        g = 23;
        b = 42;
      }

      if (inRoundedRect(x, y, center - badgeHalf, center - badgeHalf, center + badgeHalf, center + badgeHalf, badgeR)) {
        if (!inRoundedRect(x, y, center - badgeHalf + borderPad, center - badgeHalf + borderPad, center + badgeHalf - borderPad, center + badgeHalf - borderPad, Math.max(0, badgeR - borderPad))) {
          r = 226;
          g = 232;
          b = 240;
        } else if (inRoundedRect(x, y, center - innerHalf, center - innerHalf, center + innerHalf, center + innerHalf, innerR)) {
          const inVert = Math.abs(x - center) <= armHalfThick && Math.abs(y - center) <= armHalfLen;
          const inHorz = Math.abs(y - center) <= armHalfThick && Math.abs(x - center) <= armHalfLen;
          if (inVert || inHorz) {
            r = 255;
            g = 255;
            b = 255;
          } else {
            r = br;
            g = bg;
            b = bb;
          }
        } else {
          r = 255;
          g = 255;
          b = 255;
        }
      }

      const off = rowOff + 1 + x * 3;
      raw[off] = r;
      raw[off + 1] = g;
      raw[off + 2] = b;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(px, 0);
  ihdr.writeUInt32BE(px, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw, { level: 6 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

/** PNG or SVG QR code for the pharmacy website (uses uploaded shop logo in center, or medical cross fallback; error correction H). */
export const GET = staffRoute(null, async ({ ctx, req, tx }) => {
  const branch = req.nextUrl.searchParams.get("branch");
  const code = branch && ctx.branches.some((b) => b.code === branch) ? branch : null;
  const url = siteUrl(ctx.tenantSlug, code ? `/b/${code}` : "/");
  const format = req.nextUrl.searchParams.get("format") === "svg" ? "svg" : "png";
  const download = Boolean(req.nextUrl.searchParams.get("download"));
  const fileBase = `${ctx.tenantSlug}${code ? "-" + code : ""}-qr`;

  const site = await tx((dbtx) =>
    one<{ primary_color: string; logo_key: string | null; logo_mime: string | null }>(
      dbtx,
      sql`SELECT ss.primary_color, f.storage_key AS logo_key, f.mime AS logo_mime
          FROM site_settings ss
          LEFT JOIN files f ON f.id = ss.logo_file_id AND f.tenant_id = ss.tenant_id AND f.uploaded
          WHERE ss.tenant_id = ${ctx.tenantId}`,
    ),
  );
  const brandHex = /^#[0-9a-fA-F]{6}$/.test(site?.primary_color ?? "") ? site!.primary_color : "#067a3e";

  let logoDataUri: string | null = null;
  if (format === "svg" && site?.logo_key && site.logo_mime) {
    try {
      const buf = await storage.get(site.logo_key, "private");
      logoDataUri = `data:${site.logo_mime};base64,${buf.toString("base64")}`;
    } catch {
      logoDataUri = null;
    }
  }

  if (format === "svg") {
    const svg = renderQrSvg(url, brandHex, logoDataUri);
    return new Response(svg, {
      headers: {
        "content-type": "image/svg+xml; charset=utf-8",
        "cache-control": "private, no-cache",
        ...(download ? { "content-disposition": `attachment; filename="${fileBase}.svg"` } : {}),
      },
    });
  }

  const size = Math.min(1600, Math.max(240, Number(req.nextUrl.searchParams.get("size")) || 800));
  const png = renderQrPng(url, size, brandHex);
  return new Response(new Uint8Array(png), {
    headers: {
      "content-type": "image/png",
      "cache-control": "private, no-cache",
      ...(download ? { "content-disposition": `attachment; filename="${fileBase}.png"` } : {}),
    },
  });
});
