import { test as base, expect } from "@playwright/test";
import { identityHeaders, sameSite } from "./identity.mjs";

const site = process.env.SMOKE_URL!;

/** Asks the site for one address without a browser. Redirects aren't followed. */
export async function ask(path: string, init: RequestInit = {}) {
  return fetch(new URL(path, site), { redirect: "manual", signal: AbortSignal.timeout(20_000), ...init, headers: { ...(init.headers as Record<string, string>), ...(await identityHeaders()) } });
}

/** Pages opened here pass the hosting sign-in where there is one; the token goes to the site itself, never to anyone else. */
export const test = base.extend({
  context: async ({ context }, use) => {
    if (process.env.SMOKE_SIGN_IN)
      await context.route((url) => sameSite(url.href, site), async (route) => route.continue({ headers: { ...route.request().headers(), ...(await identityHeaders()) } }));
    await use(context);
  },
});
export { expect };
