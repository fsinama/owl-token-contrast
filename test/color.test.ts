import assert from "node:assert/strict";
import { test } from "node:test";
import {
  composite,
  contrast,
  luminance,
  parseColor,
  type Rgba,
  suggest,
  toHex,
} from "../src/color.ts";

const color = (input: string): Rgba => {
  const parsed = parseColor(input);
  assert.ok(parsed, `expected '${input}' to parse`);
  return parsed;
};

test("parses hex notations of every length", () => {
  assert.equal(toHex(color("#fff")), "#ffffff");
  assert.equal(toHex(color("#1A2b3C")), "#1a2b3c");
  assert.equal(toHex(color("#0008")), "#00000088");
  assert.equal(toHex(color("#11223380")), "#11223380");
});

test("parses rgb and hsl in legacy and modern syntax", () => {
  assert.equal(toHex(color("rgb(255, 0, 0)")), "#ff0000");
  assert.equal(toHex(color("rgb(0 128 255)")), "#0080ff");
  assert.equal(toHex(color("rgb(100% 0% 0%)")), "#ff0000");
  assert.equal(color("rgba(0, 0, 0, 0.5)").a, 0.5);
  assert.equal(color("rgb(0 0 0 / 45%)").a, 0.45);
  assert.equal(toHex(color("hsl(0 0% 93%)")), "#ededed");
  assert.equal(toHex(color("hsl(120, 100%, 50%)")), "#00ff00");
  assert.equal(toHex(color("hsl(240deg 100% 50%)")), "#0000ff");
});

test("parses oklab, oklch and named colours", () => {
  assert.equal(toHex(color("oklch(100% 0 0)")), "#ffffff");
  assert.equal(toHex(color("oklab(0 0 0)")), "#000000");
  assert.equal(toHex(color("oklch(55% 0.2 260)")), "#1c69e3");
  assert.equal(toHex(color("white")), "#ffffff");
  assert.equal(toHex(color("RebeccaPurple")), "#663399");
  assert.equal(color("transparent").a, 0);
});

test("returns null for what is not a colour", () => {
  for (const input of ["", "#12", "#ggg", "rgb(1, 2)", "12px", "var(--x)", "currentColor"]) {
    assert.equal(parseColor(input), null, input);
  }
});

test("computes the WCAG relative luminance", () => {
  assert.equal(luminance(color("#000")), 0);
  assert.equal(luminance(color("#fff")), 1);
  assert.ok(Math.abs(luminance(color("#808080")) - 0.2159) < 0.0001);
});

test("computes contrast ratios, in either order", () => {
  assert.equal(contrast(color("#000"), color("#fff")), 21);
  assert.equal(contrast(color("#fff"), color("#000")), 21);
  assert.equal(contrast(color("#abc"), color("#abc")), 1);
  // #767676 is the lightest grey that passes AA on white, #777777 the first that fails.
  assert.ok(contrast(color("#767676"), color("#fff")) >= 4.5);
  assert.ok(contrast(color("#777777"), color("#fff")) < 4.5);
});

test("blends a translucent foreground with its background before measuring", () => {
  assert.equal(toHex(composite(color("rgb(0 0 0 / 0.5)"), color("#fff"))), "#808080");
  // The blend is measured before it is rounded to 8 bits: 127.5, not 128.
  const translucent = contrast(color("rgb(0 0 0 / 0.5)"), color("#fff"));
  assert.ok(Math.abs(translucent - 3.9767) < 0.0001);
  assert.equal(contrast(color("rgb(0 0 0 / 0)"), color("#fff")), 1);
});

test("suggests the closest foreground that reaches the target", () => {
  const background = color("#fff");
  const better = suggest(color("#8a8a8a"), background, 4.5);
  assert.ok(better);
  assert.ok(contrast(better, background) >= 4.5);
  assert.ok(contrast(better, background) < 4.8, "stays close to the original");

  const onDark = suggest(color("#555"), color("#121212"), 4.5);
  assert.ok(onDark);
  assert.ok(luminance(onDark) > luminance(color("#555")), "lightens on a dark background");
  assert.ok(contrast(onDark, color("#121212")) >= 4.5);
});

test("keeps the hue of the colour it adjusts", () => {
  const better = suggest(color("#e88"), color("#fff"), 4.5);
  assert.ok(better);
  assert.ok(better.r > better.g && better.r > better.b);
});

test("gives no suggestion when the target cannot be reached", () => {
  assert.equal(suggest(color("#777"), color("#808080"), 7), null);
});
