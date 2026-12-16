import type { Report, Result } from "./audit.ts";

const ratio = (result: Result): string =>
  result.ratio === undefined ? "-" : `${result.ratio.toFixed(2)}:1`;

function describe(result: Result): string {
  if (result.status === "error") return result.message ?? "error";
  if (result.status === "ignored") return `ignored: ${result.message}`;
  if (result.status === "fail") {
    const hint = result.suggestion ? `, try ${result.suggestion} for ${result.fg}` : "";
    return `needs ${result.required}:1 (${result.level} ${result.use})${hint}`;
  }
  return "";
}

function summary(report: Report): string {
  const parts = [`${report.passed} passed`, `${report.failed} failed`];
  if (report.ignored > 0) parts.push(`${report.ignored} ignored`);
  if (report.errors > 0) parts.push(`${report.errors} errors`);
  return `${report.results.length} pairs checked at level ${report.level}: ${parts.join(", ")}`;
}

/** Table grouped by theme. With `all` false only the pairs that need attention are listed. */
export function formatText(report: Report, all = false): string {
  const lines: string[] = [];
  const themes = [...new Set(report.results.map((result) => result.theme))];
  for (const theme of themes) {
    const rows = report.results.filter(
      (result) => result.theme === theme && (all || result.status !== "pass"),
    );
    if (rows.length === 0) continue;
    lines.push(theme);
    const cells = rows.map((row) => [
      row.status.toUpperCase(),
      row.use,
      `${row.fg} on ${row.bg}`,
      ratio(row),
      row.fgColor && row.bgColor ? `${row.fgColor} on ${row.bgColor}` : "",
      describe(row),
    ]);
    const widths = [0, 1, 2, 3, 4].map((column) =>
      Math.max(...cells.map((cell) => (cell[column] as string).length)),
    );
    for (const cell of cells) {
      lines.push(
        `  ${cell
          .map((text, column) => (column < 5 ? text.padEnd(widths[column] as number) : text))
          .join("  ")
          .trimEnd()}`,
      );
    }
    lines.push("");
  }
  for (const entry of report.unusedIgnores) {
    lines.push(
      `unused ignore: ${entry.fg} on ${entry.bg}${entry.theme ? ` (${entry.theme})` : ""} now passes, remove it`,
    );
  }
  if (report.unusedIgnores.length > 0) lines.push("");
  lines.push(summary(report));
  return `${lines.join("\n")}\n`;
}

export function formatJson(report: Report): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}

const escapeData = (text: string): string =>
  text.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");

/** GitHub Actions annotations: one per failing pair, on the configuration file. */
export function formatGithub(report: Report, file: string): string {
  const lines = report.results
    .filter((result) => result.status === "fail" || result.status === "error")
    .map((result) => {
      const title = `${result.theme}: ${result.fg} on ${result.bg}`;
      const text =
        result.status === "error"
          ? describe(result)
          : `contrast ${ratio(result)}, ${describe(result)}`;
      return `::error file=${file},title=${escapeData(title).replace(/,/g, "%2C").replace(/:/g, "%3A")}::${escapeData(text)}`;
    });
  for (const entry of report.unusedIgnores) {
    lines.push(
      `::warning file=${file},title=unused ignore::${entry.fg} on ${entry.bg} now passes, remove it`,
    );
  }
  lines.push(summary(report));
  return `${lines.join("\n")}\n`;
}
