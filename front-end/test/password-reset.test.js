import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createElement as element } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

let vite;
before(async () => {
  vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: false,
    envDir: false,
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
});
after(() => vite?.close());

async function render(page, path) {
  const { AuthProvider } = await vite.ssrLoadModule("/src/auth/AuthContext.jsx");
  const { default: Screen } = await vite.ssrLoadModule(`/src/components/${page}.jsx`);
  return renderToStaticMarkup(
    element(MemoryRouter, { initialEntries: [path] }, element(AuthProvider, null, element(Screen))),
  );
}

test("confirmation shows one Login link on the note without a form or a stamp", async () => {
  const html = await render("ResetConfirmation", "/reset-confirmation");
  assert.match(html, /role="status"[^>]*>.*Your password has been reset/);
  assert.match(html, /<a [^>]*class="auth-page__note-link"[^>]*href="\/login"[^>]*>Login<\/a>/);
  assert.equal(html.match(/<a /g)?.length, 1);
  assert.doesNotMatch(html, /<form|<input|<button|auth-page__button-/);
});

test("a missing reset token offers a new link without exposing password inputs", async () => {
  const html = await render("ResetPassword", "/reset-password");
  assert.match(html, /role="alert"/);
  assert.match(html, /href="\/password-recovery"/);
  assert.doesNotMatch(html, /<input|<button/);
});

test("the shared layout keeps both password fields and the reset action with a token", async () => {
  const html = await render("ResetPassword", "/reset-password?token=example");
  assert.equal(html.match(/type="password"/g)?.length, 2);
  assert.match(html, /<button [^>]*type="submit"[^>]*aria-label="Reset Password"/);
});
