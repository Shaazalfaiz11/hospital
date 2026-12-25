import path from "node:path";

export const config = {
  appHost: () => process.env.APP_HOST ?? "app.localhost:3100",
  adminHost: () => process.env.ADMIN_HOST ?? "admin.localhost:3100",
  siteRoot: () => process.env.SITE_ROOT_DOMAIN ?? "localhost:3100",
  scheme: () => process.env.PUBLIC_SCHEME ?? "https",
  isProd: () => process.env.NODE_ENV === "production",
  /** Repo root: apps/* and packages/* both sit two levels down. */
  repoRoot: () => process.env.REPO_ROOT ?? path.resolve(process.cwd(), "../.."),
};

/** True on hosts without wildcard subdomains (e.g. *.onrender.com), so stores live at /site/{slug}. */
export const isPathSiteMode = () => {
  if (process.env.SITE_PATH_MODE === "true") return true;
  const root = config.siteRoot().toLowerCase();
  return root.endsWith(".onrender.com") || root.endsWith(".vercel.app");
};

export const siteUrl = (slug: string, p = "/") => {
  const rel = p.startsWith("/") ? p : `/${p}`;
  if (isPathSiteMode()) {
    return `${config.scheme()}://${config.appHost()}/site/${slug}${rel === "/" ? "" : rel}`;
  }
  return `${config.scheme()}://${slug}.${config.siteRoot()}${rel}`;
};
export const appUrl = (p = "/") => `${config.scheme()}://${config.appHost()}${p}`;
