import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { loadConfig, validateConfig } from "../src/config.ts";
import { fixtures } from "./helpers.ts";

const valid = {
  themes: { light: { source: "tokens.css" } },
  checks: [{ use: "text", fg: "ink", bg: "bg" }],
};

function project(files: Record<string, unknown>): string {
  const directory = mkdtempSync(join(tmpdir(), "owl-token-contrast-"));
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(
      join(directory, name),
      typeof content === "string" ? content : JSON.stringify(content),
    );
  }
  return directory;
}

test("accepts a minimal configuration", () => {
  assert.deepEqual(validateConfig(valid), valid);
});

test("explains what is wrong with a configuration", () => {
  const cases: [unknown, RegExp][] = [
    [[], /it must be a JSON object/],
    [{ ...valid, themes: {} }, /"themes" must name at least one theme/],
    [{ ...valid, themes: { light: {} } }, /theme "light" needs a "source" file/],
    [
      { ...valid, themes: { dark: { source: "a.css", extends: "light" } } },
      /theme "dark" extends unknown theme "light"/,
    ],
    [{ ...valid, level: "A" }, /"level" must be "AA" or "AAA"/],
    [{ ...valid, checks: [] }, /"checks" must list at least one check/],
    [{ ...valid, checks: [{ use: "body", fg: "a", bg: "b" }] }, /checks\[0\]\.use must be one of/],
    [{ ...valid, checks: [{ use: "text", fg: [], bg: "b" }] }, /checks\[0\] needs "fg" and "bg"/],
    [
      { ...valid, checks: [{ use: "text", fg: "a", bg: "b", level: "AAAA" }] },
      /checks\[0\]\.level must be/,
    ],
    [{ ...valid, ignore: [{ fg: "a", bg: "b" }] }, /ignore\[0\] needs "fg", "bg" and a "reason"/],
  ];
  for (const [raw, message] of cases) {
    assert.throws(() => validateConfig(raw), { name: "TokenError", message });
  }
});

test("loads each theme from its CSS rule, a dark theme on top of the light one", () => {
  const input = loadConfig(join(fixtures, "token-contrast.config.json"));
  assert.deepEqual(Object.keys(input.themes), ["light", "dark"]);
  assert.equal(input.level, "AA");
  assert.equal(input.checks.length, 4);
  const { light, dark } = input.themes;
  assert.equal(light?.get("bg"), "var(--white)");
  assert.equal(dark?.get("bg"), "#121212");
  assert.equal(dark?.get("accent"), "#b8860b", "inherited from the light theme");
  assert.equal(dark?.size, light?.size);
});

test("loads themes from a JSON token file and a media query", () => {
  const directory = project({
    "tokens.json": { light: { ink: { $value: "#111" }, bg: { $value: "{white}" }, white: "#fff" } },
    "site.css":
      ":root { --ink: #111; } @media (prefers-color-scheme: dark) { :root { --ink: #eee; } }",
    "token-contrast.config.json": {
      themes: {
        json: { source: "tokens.json", path: "light" },
        auto: { source: "site.css", media: "prefers-color-scheme: dark" },
      },
      checks: [{ use: "text", fg: "ink", bg: "bg" }],
    },
  });
  try {
    const input = loadConfig(join(directory, "token-contrast.config.json"));
    assert.equal(input.themes.json?.get("bg"), "{white}");
    assert.deepEqual([...(input.themes.auto ?? [])], [["ink", "#eee"]]);
  } finally {
    rmSync(directory, { recursive: true });
  }
});

test("reports missing files, invalid JSON and themes that extend each other", () => {
  assert.throws(() => loadConfig(join(fixtures, "nope.json")), /configuration file .* not found/);
  const directory = project({
    "broken.json": "{ not json",
    "missing.json": { ...valid, themes: { light: { source: "gone.css" } } },
    "empty.css": "body { color: red; }",
    "nomatch.json": { ...valid, themes: { light: { source: "empty.css" } } },
    "loop.json": {
      ...valid,
      themes: {
        a: { source: "empty.css", selector: "body", extends: "b" },
        b: { source: "empty.css", selector: "body", extends: "a" },
      },
    },
  });
  try {
    const load = (name: string) => () => loadConfig(join(directory, name));
    assert.throws(load("broken.json"), /is not valid JSON/);
    assert.throws(load("missing.json"), { message: `theme "light": file 'gone.css' not found` });
    assert.throws(load("nomatch.json"), {
      message: `theme "light": no rule matches selector ':root'`,
    });
    assert.throws(load("loop.json"), {
      message: "themes extend each other in a loop: a -> b -> a",
    });
  } finally {
    rmSync(directory, { recursive: true });
  }
});
