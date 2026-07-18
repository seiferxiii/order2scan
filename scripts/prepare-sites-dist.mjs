import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

const root = process.cwd();
const nextOut = join(root, "apps", "web", "out");
const dist = join(root, "dist");

const worker = String.raw`
const htmlRoutes = new Set([
  "/",
  "/accept-invite",
  "/cashier",
  "/dashboard",
  "/forgot-password",
  "/kitchen",
  "/menu",
  "/order",
  "/platform",
  "/reports",
  "/sign-in",
  "/sign-up",
  "/staff",
  "/stores",
  "/subscriptions",
  "/tables",
]);

function assetRequest(request, pathname) {
  const url = new URL(request.url);
  url.pathname = pathname;
  url.search = "";
  return new Request(url, request);
}

async function fetchAsset(request, env, pathname = new URL(request.url).pathname) {
  return env.ASSETS.fetch(assetRequest(request, pathname));
}

function hasExtension(pathname) {
  return /\/[^/]+\.[^/]+$/.test(pathname);
}

function withCacheHeaders(response, pathname) {
  const headers = new Headers(response.headers);

  if (pathname.startsWith("/_next/static/")) {
    headers.set("cache-control", "public, max-age=31536000, immutable");
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

const worker = {
  async fetch(request, env) {
    if (!env?.ASSETS) {
      return new Response("Missing Sites assets binding", { status: 500 });
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: { allow: "GET, HEAD" },
      });
    }

    const url = new URL(request.url);
    const pathname = url.pathname === "" ? "/" : url.pathname;

    const direct = await fetchAsset(request, env, pathname);
    if (direct.status !== 404) {
      return withCacheHeaders(direct, pathname);
    }

    if (!hasExtension(pathname)) {
      const routePath = pathname === "/" ? "/index.html" : pathname + ".html";
      if (htmlRoutes.has(pathname)) {
        const route = await fetchAsset(request, env, routePath);
        if (route.status !== 404) {
          return route;
        }
      }

      const index = await fetchAsset(request, env, "/index.html");
      if (index.status !== 404) {
        return index;
      }
    }

    const notFound = await fetchAsset(request, env, "/404.html");
    if (notFound.status !== 404) {
      return new Response(notFound.body, {
        status: 404,
        headers: notFound.headers,
      });
    }

    return direct;
  },
};

export default worker;
`;

await rm(dist, { recursive: true, force: true });
await mkdir(join(dist, "server"), { recursive: true });
await cp(nextOut, join(dist, "client"), { recursive: true });
await writeFile(join(dist, "server", "index.js"), worker.trimStart());
