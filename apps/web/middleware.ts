import { NextResponse, type NextRequest } from "next/server";

/**
 * Host-based routing inside one Next.js app:
 *   app.<root>        staff app (dashboard, POS, API)
 *   admin.<root>      platform console  -> /admin/*
 *   {slug}.<root>     pharmacy website  -> /site/{slug}/*
 * Plus a CSRF guard: mutations must come from the same origin.
 */
export function middleware(req: NextRequest) {
  const host = (req.headers.get("host") ?? "").toLowerCase();
  const appHost = (process.env.APP_HOST ?? "app.localhost:3100").toLowerCase();
  const adminHost = (process.env.ADMIN_HOST ?? "admin.localhost:3100").toLowerCase();
  const root = (process.env.SITE_ROOT_DOMAIN ?? "localhost:3100").toLowerCase();
  const path = req.nextUrl.pathname;

  if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    const origin = req.headers.get("origin");
    if (origin) {
      let originHost = "";
      try {
        originHost = new URL(origin).host.toLowerCase();
      } catch {}
      if (originHost !== host) {
        return NextResponse.json({ error: { code: "FORBIDDEN", message: "Cross-site request blocked" } }, { status: 403 });
      }
    }
  }

  // Signed local-disk upload/download URLs and health/ping checks work on every host.
  if (path.startsWith("/api/files/local") || path === "/api/health" || path === "/api/ping") return NextResponse.next();

  if (host === adminHost) {
    if (path.startsWith("/admin") || path.startsWith("/api") || path === "/login") return NextResponse.next();
    const url = req.nextUrl.clone();
    url.pathname = `/admin${path === "/" ? "" : path}`;
    return NextResponse.rewrite(url);
  }

  const pathMode = process.env.SITE_PATH_MODE === "true" || root.endsWith(".onrender.com") || root.endsWith(".vercel.app");
  if (host === appHost || host === root || host.startsWith("127.0.0.1") || host === `localhost`) {
    if (path.startsWith("/admin")) return new NextResponse("Not found", { status: 404 });
    if (path.startsWith("/site/")) return pathMode ? NextResponse.next() : new NextResponse("Not found", { status: 404 });
    if (path === "/" && !req.cookies.get("ms_session")?.value) {
      const url = req.nextUrl.clone();
      url.pathname = "/welcome";
      return NextResponse.rewrite(url);
    }
    return NextResponse.next();
  }

  if (host.endsWith(`.${root}`)) {
    const slug = host.slice(0, -(root.length + 1));
    if (!/^[a-z0-9-]+$/.test(slug)) return new NextResponse("Not found", { status: 404 });
    const url = req.nextUrl.clone();
    url.pathname = `/site/${slug}${path === "/" ? "" : path}`;
    return NextResponse.rewrite(url);
  }

  return new NextResponse("Unknown host", { status: 404 });
}

export const config = {
  runtime: "nodejs",
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt).*)"],
};
