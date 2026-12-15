import { test } from "node:test";
import assert from "node:assert/strict";
import { contentSecurityPolicy, securityHeaders } from "@/lib/security-headers";

const prod = { isDev: false, isProd: true, onVercel: true };
const dev = { isDev: true, isProd: false, onVercel: false };

const header = (env: typeof prod, key: string) => securityHeaders(env).find((h) => h.key === key)?.value;
const directive = (csp: string, name: string) =>
  csp
    .split(";")
    .map((d) => d.trim())
    .find((d) => d.startsWith(`${name} `) || d === name);

test("production sends HSTS and the base protections", () => {
  assert.equal(header(prod, "Strict-Transport-Security"), "max-age=63072000; includeSubDomains");
  assert.equal(header(prod, "X-Content-Type-Options"), "nosniff");
  assert.equal(header(prod, "Referrer-Policy"), "strict-origin-when-cross-origin");
  assert.equal(header(prod, "X-Frame-Options"), "DENY");
  assert.match(header(prod, "Permissions-Policy") ?? "", /camera=\(self\)/);
});

test("development has no HSTS", () => {
  assert.equal(header(dev, "Strict-Transport-Security"), undefined);
});

test("production CSP: no eval, no framing, no plugins, upgrades on Vercel", () => {
  const csp = contentSecurityPolicy(prod);
  assert.equal(directive(csp, "script-src"), "script-src 'self' 'unsafe-inline'");
  assert.equal(directive(csp, "frame-ancestors"), "frame-ancestors 'none'");
  assert.equal(directive(csp, "object-src"), "object-src 'none'");
  assert.equal(directive(csp, "connect-src"), "connect-src 'self'");
  assert.ok(directive(csp, "upgrade-insecure-requests"));
  assert.doesNotMatch(csp, /unsafe-eval/);
});

test("CSP keeps what the app needs: QR data/blob images, self-hosted fonts", () => {
  const csp = contentSecurityPolicy(prod);
  assert.equal(directive(csp, "img-src"), "img-src 'self' data: blob:");
  assert.equal(directive(csp, "font-src"), "font-src 'self'");
  assert.equal(directive(csp, "form-action"), "form-action 'self'");
});

test("development CSP allows eval and HMR websockets, and never upgrades local http", () => {
  const csp = contentSecurityPolicy(dev);
  assert.match(directive(csp, "script-src") ?? "", /'unsafe-eval'/);
  assert.match(directive(csp, "connect-src") ?? "", /ws:/);
  assert.equal(directive(csp, "upgrade-insecure-requests"), undefined);
  // next start محليًا (إنتاج بلا Vercel): لا ترقية تكسر http://localhost
  assert.equal(directive(contentSecurityPolicy({ isDev: false, isProd: true, onVercel: false }), "upgrade-insecure-requests"), undefined);
});
