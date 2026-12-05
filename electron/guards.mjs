// Which pages may open inside the app instead of the user's browser.
const hostIs = (host, base) => host === base || host.endsWith(`.${base}`);

const AUTH_HOSTS = [
  "workos.com", "authkit.app", "accounts.google.com", "github.com", "login.microsoftonline.com",
  "login.live.com", "appleid.apple.com",
];
const CHECKOUT_HOSTS = ["whop.com", "sandbox.whop.com"];

function parse(url) {
  try {
    const u = new URL(String(url));
    return u.protocol === "https:" ? u : null;
  } catch { return null; }
}

/** Sign-in pages the main window may navigate to. The app window stays the one that gets signed in. */
export function isAuthUrl(url) {
  const u = parse(url);
  return Boolean(u && AUTH_HOSTS.some((h) => hostIs(u.hostname, h)));
}

/** Whop checkout pages that open in a separate in-app window. */
export function isCheckoutUrl(url) {
  const u = parse(url);
  return Boolean(u && CHECKOUT_HOSTS.some((h) => hostIs(u.hostname, h)) && /^\/checkout\//.test(u.pathname));
}

/**
 * After a payment Whop sends the buyer to the seller's community pages (home, chat, joined, hub).
 * Any whop.com page that is not a /checkout/ page means the checkout step is over.
 */
export function isCheckoutFinished(url) {
  const u = parse(url);
  if (!u || !CHECKOUT_HOSTS.some((h) => hostIs(u.hostname, h))) return false;
  return !/^\/(checkout|payments?|embedded)\//.test(u.pathname);
}

/** Inside the checkout window any https page is fine (card 3-D Secure, wallets). Nothing else. */
export function isCheckoutWindowNavigation(url) {
  return Boolean(parse(url));
}
