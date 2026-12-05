import test from "node:test";
import assert from "node:assert/strict";
import { isCheckoutFinished, isAuthUrl, isCheckoutUrl, isCheckoutWindowNavigation } from "../electron/guards.mjs";

test("sign-in pages stay in the app window", () => {
  assert.equal(isAuthUrl("https://api.workos.com/user_management/authorize?x=1"), true);
  assert.equal(isAuthUrl("https://foo-bar.authkit.app/"), true);
  assert.equal(isAuthUrl("https://accounts.google.com/o/oauth2/auth"), true);
  assert.equal(isAuthUrl("http://api.workos.com/"), false);
  assert.equal(isAuthUrl("https://workos.com.evil.example/"), false);
  assert.equal(isAuthUrl("https://evil.example/?u=workos.com"), false);
});
test("only Whop checkout pages open the checkout window", () => {
  assert.equal(isCheckoutUrl("https://sandbox.whop.com/checkout/plan_D0ntnFFnRrjoH/"), true);
  assert.equal(isCheckoutUrl("https://whop.com/checkout/plan_x/"), true);
  assert.equal(isCheckoutUrl("https://whop.com/other"), false);
  assert.equal(isCheckoutUrl("https://whop.com.evil.example/checkout/plan_x/"), false);
  assert.equal(isCheckoutUrl("file:///etc/passwd"), false);
});
test("checkout window navigates only over https", () => {
  assert.equal(isCheckoutWindowNavigation("https://secure.bank.example/3ds"), true);
  assert.equal(isCheckoutWindowNavigation("http://x.example/"), false);
  assert.equal(isCheckoutWindowNavigation("file:///c:/x"), false);
  assert.equal(isCheckoutWindowNavigation("javascript:alert(1)"), false);
});
test("leaving the checkout for the community hub ends the checkout", () => {
  assert.equal(isCheckoutFinished("https://sandbox.whop.com/home/"), true);
  assert.equal(isCheckoutFinished("https://sandbox.whop.com/joined/motif-test/"), true);
  assert.equal(isCheckoutFinished("https://whop.com/hub/"), true);
  assert.equal(isCheckoutFinished("https://sandbox.whop.com/checkout/plan_D0ntnFFnRrjoH/?session=chs_1"), false);
  assert.equal(isCheckoutFinished("https://secure.bank.example/3ds"), false);
  assert.equal(isCheckoutFinished("https://whop.com.evil.example/home/"), false);
});
