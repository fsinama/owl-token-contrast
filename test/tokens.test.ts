import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { readCssTokens, readJsonTokens, resolveToken, TokenError } from "../src/tokens.ts";
import { fixtures } from "./helpers.ts";

const css = readFileSync(join(fixtures, "tokens.css"), "utf8");
const json: unknown = JSON.parse(readFileSync(join(fixtures, "tokens.json"), "utf8"));

test("reads the custom properties of the matching rule only", () => {
  const tokens = readCssTokens(css, { selector: ":root" });
  assert.equal(tokens.get("bg"), "var(--white)");
  assert.equal(tokens.get("ink"), "#1a1a1a");
  assert.equal(tokens.get("border"), "rgb(0 0 0 / 0.45)");
  assert.equal(tokens.size, 10);
});

test("drops comments and survives braces and semicolons inside strings", () => {
  const tokens = readCssTokens(css, { selector: ":root" });
  assert.equal(tokens.get("ink-muted"), "#8a8a8a");
  assert.equal(tokens.get("font"), '"Inter');
  assert.equal(tokens.get("ink"), "#1a1a1a");
});

test("matches a selector whatever its quotes, spacing and place in a list", () => {
  for (const selector of [
    ':root[data-theme="dark"]',
    ":root[data-theme='dark']",
    ":root[data-theme=dark]",
    ".theme-dark",
  ]) {
    const tokens = readCssTokens(css, { selector });
    assert.equal(tokens.get("bg"), "#121212", selector);
    assert.equal(tokens.has("accent"), false, selector);
  }
});

test("reads a rule inside a media query only when asked for it", () => {
  const tokens = readCssTokens(css, { selector: ":root", media: "prefers-color-scheme: dark" });
  assert.deepEqual(
    [...tokens],
    [
      ["bg", "#000"],
      ["ink", "#fff"],
    ],
  );
});

test("lets a later declaration win, as the cascade does", () => {
  const tokens = readCssTokens(":root { --a: red; } :root { --a: blue !important; }", {
    selector: ":root",
  });
  assert.equal(tokens.get("a"), "blue");
});

test("reports a selector that matches nothing and unbalanced braces", () => {
  assert.throws(() => readCssTokens(css, { selector: ".missing" }), {
    name: "TokenError",
    message: "no rule matches selector '.missing'",
  });
  assert.throws(() => readCssTokens(":root { --a: red;", { selector: ":root" }), TokenError);
  assert.throws(() => readCssTokens(":root { } }", { selector: ":root" }), TokenError);
});

test("flattens DTCG, Style Dictionary and plain JSON trees", () => {
  assert.deepEqual(
    [...readJsonTokens(json, "color.light")],
    [
      ["bg", "#ffffff"],
      ["text.default", "#1a1a1a"],
      ["text.muted", "{text.default}"],
    ],
  );
  assert.deepEqual(
    [...readJsonTokens(json, "color.dark")],
    [
      ["bg", "#121212"],
      ["text.default", "#ededed"],
      ["text.muted", "#555555"],
    ],
  );
  assert.equal(readJsonTokens(json).get("color.light.bg"), "#ffffff");
  assert.throws(() => readJsonTokens(json, "color.sepia"), {
    message: "path 'color.sepia' does not exist in the token file",
  });
});

test("follows references down to a literal", () => {
  const tokens = new Map([
    ["white", "#fff"],
    ["bg", "var(--white)"],
    ["page", "var( --bg )"],
    ["alias", "{page}"],
    ["fallback", "var(--missing, #123456)"],
  ]);
  assert.equal(resolveToken("alias", tokens), "#fff");
  assert.equal(resolveToken("fallback", tokens), "#123456");
});

test("refuses unknown names and cycles", () => {
  const tokens = new Map([
    ["a", "var(--b)"],
    ["b", "{a}"],
    ["c", "var(--nowhere)"],
  ]);
  assert.throws(() => resolveToken("a", tokens), { message: "circular reference: a -> b -> a" });
  assert.throws(() => resolveToken("c", tokens), { message: "token 'nowhere' is not defined" });
  assert.throws(() => resolveToken("zzz", tokens), TokenError);
});
