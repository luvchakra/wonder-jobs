/**
 * How the release checks get past the hosting sign-in on the test site and on a version that isn't live yet, with
 * nothing stored anywhere (docs/RELEASES.md): GitHub signs a short-lived token for the run, and Vercel lets this
 * repository's main branch in ("Trusted Sources" in the project's settings). Everyone else still meets the sign-in.
 *
 * The token goes only to the address being checked, and is hidden in the run's public log.
 */
export const HEADER = "x-vercel-trusted-oidc-idp-token";
const AUDIENCE = "https://github.com/luvchakra";
const RENEW_BEFORE_MS = 90_000;

let kept = { token: "", until: 0 };

/**
 * The header for one request, or none where no sign-in is in the way (SMOKE_SIGN_IN unset).
 * @returns {Promise<Record<string, string>>}
 */
export async function identityHeaders(env = process.env, now = Date.now(), fetcher = fetch) {
  if (env.SMOKE_SIGN_IN !== "github") return {};
  if (kept.until - RENEW_BEFORE_MS < now) {
    const res = await fetcher(`${env.ACTIONS_ID_TOKEN_REQUEST_URL}&audience=${encodeURIComponent(AUDIENCE)}`, { headers: { authorization: `Bearer ${env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` } });
    if (!res.ok) throw new Error(`GitHub gave no identity token (${res.status}). The job needs "id-token: write".`);
    const token = (await res.json()).value;
    console.log(`::add-mask::${token}`);
    kept = { token, until: JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8")).exp * 1000 };
  }
  return { [HEADER]: kept.token };
}

/** Whether a request goes to the site being checked, the only place the token may be sent. */
export const sameSite = (url, site) => new URL(url).origin === new URL(site).origin;
