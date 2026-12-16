import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import type { Report } from "../src/audit.ts";
import { cli, fixtures } from "./helpers.ts";

const bin = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "bin.ts");

test("lists the failing pairs and exits 1", () => {
  const { code, out, err } = cli([]);
  assert.equal(code, 1);
  assert.equal(err, "");
  assert.equal(
    out,
    [
      "light",
      "  FAIL  text  ink-muted on bg       3.45:1  #8a8a8a on #ffffff  needs 4.5:1 (AA text), try #777676 for ink-muted",
      "  FAIL  text  ink-muted on surface  3.13:1  #8a8a8a on #f4f4f1  needs 4.5:1 (AA text), try #706f6f for ink-muted",
      "",
      "16 pairs checked at level AA: 14 passed, 2 failed",
      "",
    ].join("\n"),
  );
});

test("--all also lists the pairs that pass", () => {
  const { out } = cli(["--all"]);
  assert.match(out, /^dark$/m);
  assert.match(out, /^ {2}PASS {2}ui +border on bg +3\.82:1 +#ffffff66 on #121212$/m);
  assert.equal(out.split("\n").filter((line) => /^ {2}(PASS|FAIL)/.test(line)).length, 16);
});

test("--level raises the bar for the whole run", () => {
  const { code, out } = cli(["--level", "aaa"]);
  assert.equal(code, 1);
  assert.match(out, /16 pairs checked at level AAA: 11 passed, 5 failed/);
  assert.match(out, /needs 7:1 \(AAA text\)/);
});

test("--format json prints the whole report", () => {
  const { code, out } = cli(["-f", "json"]);
  assert.equal(code, 1);
  const report = JSON.parse(out) as Report;
  assert.equal(report.results.length, 16);
  assert.equal(report.failed, 2);
  assert.deepEqual(
    report.results.filter((result) => result.status === "fail").map((result) => result.suggestion),
    ["#777676", "#706f6f"],
  );
});

test("--format github prints one annotation per failing pair", () => {
  const { out } = cli(["-f", "github", "-c", "token-contrast.config.json"]);
  const lines = out.trimEnd().split("\n");
  assert.equal(lines.length, 3);
  assert.equal(
    lines[0],
    "::error file=token-contrast.config.json,title=light%3A ink-muted on bg::contrast 3.45:1, needs 4.5:1 (AA text), try #777676 for ink-muted",
  );
});

test("exits 0 once every pair passes or is ignored, and flags stale ignores", () => {
  const directory = mkdtempSync(join(tmpdir(), "owl-token-contrast-"));
  try {
    writeFileSync(join(directory, "t.css"), ":root { --ink: #111; --soft: #999; --bg: #fff; }");
    writeFileSync(
      join(directory, "token-contrast.config.json"),
      JSON.stringify({
        themes: { light: { source: "t.css" } },
        checks: [{ use: "text", fg: ["ink", "soft"], bg: "bg" }],
        ignore: [
          { fg: "soft", bg: "bg", reason: "placeholder text" },
          { fg: "ink", bg: "bg", reason: "fixed since" },
        ],
      }),
    );
    const { code, out } = cli([], directory);
    assert.equal(code, 0);
    assert.match(
      out,
      /IGNORED {2}text {2}soft on bg {2}2\.84:1 {2}#999999 on #ffffff {2}ignored: placeholder text/,
    );
    assert.match(out, /^unused ignore: ink on bg now passes, remove it$/m);
    assert.match(out, /2 pairs checked at level AA: 1 passed, 0 failed, 1 ignored/);
    assert.match(cli(["-f", "github"], directory).out, /^::warning file=.*title=unused ignore::/m);
  } finally {
    rmSync(directory, { recursive: true });
  }
});

test("exits 2 on a usage or configuration problem", () => {
  assert.deepEqual(cli(["--format", "xml"]), { code: 2, out: "", err: "Unknown format 'xml'\n" });
  assert.deepEqual(cli(["--level", "A"]), { code: 2, out: "", err: "--level must be AA or AAA\n" });
  assert.equal(cli(["--nope"]).code, 2);
  const missing = cli(["-c", "absent.json"]);
  assert.equal(missing.code, 2);
  assert.match(missing.err, /configuration file '.*absent\.json' not found/);
});

test("ratio measures two colours given on the command line", () => {
  assert.deepEqual(cli(["ratio", "#777", "white"]), {
    code: 0,
    err: "",
    out: [
      "4.47:1",
      "text        AA fail  AAA fail",
      "large text  AA pass  AAA fail",
      "ui, focus   AA pass",
      "",
    ].join("\n"),
  });
  assert.equal(cli(["ratio", "#000", "#fff"]).out.split("\n")[0], "21.00:1");
  assert.deepEqual(cli(["ratio", "#000", "nope"]), {
    code: 2,
    out: "",
    err: "Not a colour: nope\n",
  });
  assert.equal(cli(["ratio", "#000", "#fff8"]).err, "The background must be opaque\n");
  assert.equal(cli(["ratio", "#000"]).code, 2);
});

test("prints its version and its help", () => {
  assert.deepEqual(cli(["--version"]), { code: 0, out: "0.1.0\n", err: "" });
  const help = cli(["--help"]);
  assert.equal(help.code, 0);
  assert.match(help.out, /Usage: owl-token-contrast/);
});

test("runs as a program with the right exit code", () => {
  assert.equal(execFileSync(process.execPath, [bin, "--version"], { encoding: "utf8" }), "0.1.0\n");
  const failing = spawnSync(process.execPath, [bin], { cwd: fixtures, encoding: "utf8" });
  assert.equal(failing.status, 1);
  assert.match(failing.stdout, /16 pairs checked at level AA: 14 passed, 2 failed/);
});
