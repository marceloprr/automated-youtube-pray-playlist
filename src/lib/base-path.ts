/** Public URL prefix when the app is served under a subpath (e.g. /vigil-dashboard). */
export const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/$/, "");

/** Prefix an app-relative path with {@link basePath}. */
export function withBasePath(path: string): string {
  if (!basePath) return path;
  return `${basePath}${path.startsWith("/") ? path : `/${path}`}`;
}
