import assert from "node:assert/strict";
import { test } from "node:test";
import { audit, type Check } from "../src/audit.ts";

const theme = (tokens: Record<string, string>) => ({ t: new Map(Object.entries(tokens)) });
const one = (tokens: Record<string, string>, check: Check, extra = {}) => {
  const report = audit({ themes: theme(tokens), checks: [check], ...extra });
  assert.equal(report.results.length, 1);
  return { report, result: report.results[0] as (typeof report.results)[number] };
};

test("applies the WCAG threshold of each use", () => {
  const tokens = { fg: "#777777", bg: "#ffffff" }; // 4.47:1
  const status = (use: Check["use"], level?: "AA" | "AAA") =>
    one(tokens, { use, fg: "fg", bg: "bg" }, level ? { level } : {}).result.status;
  assert.equal(status("text"), "fail");
  assert.equal(status("large-text"), "pass");
  assert.equal(status("large-text", "AAA"), "fail");
  assert.equal(status("ui"), "pass");
  assert.equal(status("focus", "AAA"), "pass");
});

test("cuts the ratio instead of rounding it up to a pass", () => {
  // #777777 on white is 4.478...: never shown or accepted as 4.5.
  const { result } = one({ fg: "#777777", bg: "#fff" }, { use: "text", fg: "fg", bg: "bg" });
  assert.equal(result.ratio, 4.47);
  assert.equal(result.required, 4.5);
  assert.equal(result.status, "fail");
  const edge = one({ fg: "#767676", bg: "#fff" }, { use: "text", fg: "fg", bg: "bg" });
  assert.equal(edge.result.ratio, 4.54);
  assert.equal(edge.result.status, "pass");
});

test("tests every foreground on every background, in every theme", () => {
  const report = audit({
    themes: {
      light: new Map([
        ["a", "#000"],
        ["b", "#222"],
        ["x", "#fff"],
        ["y", "#eee"],
      ]),
      dark: new Map([
        ["a", "#fff"],
        ["b", "#ddd"],
        ["x", "#000"],
        ["y", "#111"],
      ]),
    },
    checks: [{ use: "text", fg: ["a", "b"], bg: ["x", "y"] }],
  });
  assert.equal(report.results.length, 8);
  assert.equal(report.passed, 8);
  assert.deepEqual(
    report.results.slice(0, 4).map((result) => `${result.theme}:${result.fg}/${result.bg}`),
    ["light:a/x", "light:b/x", "light:a/y", "light:b/y"],
  );
});

test("reports a failing pair with a foreground that would pass", () => {
  const { report, result } = one(
    { muted: "#8a8a8a", bg: "var(--white)", white: "#ffffff" },
    { use: "text", fg: "muted", bg: "bg" },
  );
  assert.equal(report.failed, 1);
  assert.deepEqual(result, {
    theme: "t",
    use: "text",
    fg: "muted",
    bg: "bg",
    required: 4.5,
    level: "AA",
    ratio: 3.45,
    fgColor: "#8a8a8a",
    bgColor: "#ffffff",
    status: "fail",
    suggestion: "#777676",
  });
});

test("a check can set its own level", () => {
  const { result } = one(
    { fg: "#767676", bg: "#fff" },
    { use: "text", fg: "fg", bg: "bg", level: "AAA" },
  );
  assert.equal(result.level, "AAA");
  assert.equal(result.required, 7);
  assert.equal(result.status, "fail");
});

test("blends a translucent foreground with the background", () => {
  const { result } = one(
    { border: "rgb(0 0 0 / 0.45)", bg: "#fff" },
    { use: "ui", fg: "border", bg: "bg" },
  );
  assert.equal(result.status, "pass");
  assert.equal(result.ratio, 3.35);
  assert.equal(result.fgColor, "#00000073");
});

test("needs to know what lies under a translucent background", () => {
  const tokens = { ink: "#fff", scrim: "rgba(0, 0, 0, 0.5)", page: "#fff", glass: "#fff8" };
  const alone = one(tokens, { use: "text", fg: "ink", bg: "scrim" });
  assert.equal(alone.result.status, "error");
  assert.match(alone.result.message ?? "", /translucent: name the token under it with "over"/);
  assert.equal(alone.report.errors, 1);

  const over = one(tokens, { use: "text", fg: "ink", bg: "scrim", over: "page" });
  assert.equal(over.result.bgColor, "#808080");
  assert.equal(over.result.ratio, 3.97);
  assert.equal(over.result.status, "fail");

  const glass = one(tokens, { use: "text", fg: "ink", bg: "scrim", over: "glass" });
  assert.equal(glass.result.status, "error");
  assert.match(glass.result.message ?? "", /must be opaque/);
});

test("turns unreadable tokens into errors, one pair at a time", () => {
  const report = audit({
    themes: theme({ ink: "#000", bg: "#fff", size: "12px", loop: "var(--loop)" }),
    checks: [{ use: "text", fg: ["ink", "size", "loop", "ghost"], bg: "bg" }],
  });
  assert.deepEqual(
    report.results.map((result) => [result.status, result.message]),
    [
      ["pass", undefined],
      ["error", "token 'size' is not a colour this tool can read: 12px"],
      ["error", "circular reference: loop -> loop"],
      ["error", "token 'ghost' is not defined"],
    ],
  );
  assert.equal(report.errors, 3);
});

test("ignores a failing pair that has a reason, in the named theme only", () => {
  const themes = {
    light: new Map([
      ["muted", "#8a8a8a"],
      ["bg", "#fff"],
    ]),
    dark: new Map([
      ["muted", "#555"],
      ["bg", "#121212"],
    ]),
  };
  const checks: Check[] = [{ use: "text", fg: "muted", bg: "bg" }];
  const report = audit({
    themes,
    checks,
    ignore: [{ theme: "light", fg: "muted", bg: "bg", reason: "disabled state" }],
  });
  assert.deepEqual(
    report.results.map((result) => result.status),
    ["ignored", "fail"],
  );
  assert.equal(report.results[0]?.message, "disabled state");
  assert.equal(report.ignored, 1);
  assert.equal(report.failed, 1);

  const both = audit({ themes, checks, ignore: [{ fg: "muted", bg: "bg", reason: "disabled" }] });
  assert.equal(both.ignored, 2);
  assert.deepEqual(both.unusedIgnores, []);
});

test("lists the ignore entries that no longer match a failure", () => {
  const stale = { fg: "ink", bg: "bg", reason: "old exception" };
  const report = audit({
    themes: theme({ ink: "#000", bg: "#fff" }),
    checks: [{ use: "text", fg: "ink", bg: "bg" }],
    ignore: [stale],
  });
  assert.equal(report.passed, 1);
  assert.deepEqual(report.unusedIgnores, [stale]);
});
