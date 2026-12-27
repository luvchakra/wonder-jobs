import { test as base, expect, type Route } from "@playwright/test";
import { identityHeaders, sameSite } from "./identity.mjs";

const site = process.env.SMOKE_URL!;

/** Asks the site for one address without a browser. Redirects aren't followed. */
export async function ask(path: string, init: RequestInit = {}) {
  return fetch(new URL(path, site), { redirect: "manual", signal: AbortSignal.timeout(20_000), ...init, headers: { ...(init.headers as Record<string, string>), ...(await identityHeaders()) } });
}

/**
 * Fetches one request with the pass, and never follows a redirect: a header given to route.continue() goes along to
 * wherever the site redirects, another company's sign-in included. No page checked in a browser redirects; to check that
 * one does, use ask(). The reason is ours alone, because Playwright's own error lists the request's headers.
 */
async function withPass(route: Route) {
  const res = await route.fetch({ headers: { ...route.request().headers(), ...(await identityHeaders()) }, maxRedirects: 0 }).catch(() => null);
  const path = new URL(route.request().url()).pathname;
  if (res && !(res.status() >= 300 && res.status() < 400 && res.headers().location)) return route.fulfill({ response: res }).catch(() => {});
  console.log(res ? `${path} redirects, so it wasn't opened` : `${path} didn't answer`);
  return route.abort().catch(() => {});
}

/** Pages opened here pass the hosting sign-in where there is one; the pass goes to the site itself, never to anyone else. */
export const test = base.extend({
  context: async ({ context }, use) => {
    // Pictures, and pages fetched ahead in case someone clicks, only use up hosting here. Added last, so it is asked first.
    const skipExtras = (route: Route) => {
      const r = route.request();
      const ahead = r.headers()["next-router-prefetch"] || r.headers()["purpose"] === "prefetch";
      return ahead || ["image", "media", "font"].includes(r.resourceType()) ? route.abort() : route.fallback();
    };
    if (process.env.SMOKE_SIGN_IN) await context.route((url) => sameSite(url.href, site), withPass);
    await context.route("**/*", skipExtras);
    await use(context);
  },
});
export { expect };
