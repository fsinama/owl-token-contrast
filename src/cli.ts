import { relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { audit, type Level, VERSION } from "./audit.ts";
import { contrast, parseColor } from "./color.ts";
import { CONFIG_FILE, loadConfig } from "./config.ts";
import { formatGithub, formatJson, formatText } from "./format.ts";
import { TokenError } from "./tokens.ts";

const HELP = `Usage: owl-token-contrast [options]
       owl-token-contrast ratio <foreground> <background>

Checks the colour pairs declared in ${CONFIG_FILE} against the
WCAG 2 contrast minimums, in every theme.

Options:
  -c, --config <file>   Configuration file (default: ${CONFIG_FILE})
  -l, --level <level>   AA or AAA, overrides the configuration
  -f, --format <kind>   text (default), json or github
  -a, --all             List the passing pairs too
  -h, --help
  -v, --version

Exit codes: 0 every pair passes, 1 a pair fails or cannot be read, 2 usage or configuration error.
`;

export interface CliIO {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  cwd: string;
}

const defaultIO: CliIO = {
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
  cwd: process.cwd(),
};

function ratioCommand(args: string[], io: CliIO): number {
  if (args.length !== 2) {
    io.stderr("Usage: owl-token-contrast ratio <foreground> <background>\n");
    return 2;
  }
  const [foreground, background] = args.map((value) => parseColor(value));
  if (!foreground || !background) {
    io.stderr(`Not a colour: ${args[foreground ? 1 : 0]}\n`);
    return 2;
  }
  if (background.a < 1) {
    io.stderr("The background must be opaque\n");
    return 2;
  }
  const exact = contrast(foreground, background);
  const verdict = (minimum: number): string => (exact >= minimum ? "pass" : "fail");
  io.stdout(
    `${(Math.floor(exact * 100) / 100).toFixed(2)}:1\n` +
      `text        AA ${verdict(4.5)}  AAA ${verdict(7)}\n` +
      `large text  AA ${verdict(3)}  AAA ${verdict(4.5)}\n` +
      `ui, focus   AA ${verdict(3)}\n`,
  );
  return 0;
}

export function run(argv: string[], io: CliIO = defaultIO): number {
  if (argv[0] === "ratio") return ratioCommand(argv.slice(1), io);
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: false,
      options: {
        config: { type: "string", short: "c", default: CONFIG_FILE },
        level: { type: "string", short: "l" },
        format: { type: "string", short: "f", default: "text" },
        all: { type: "boolean", short: "a", default: false },
        help: { type: "boolean", short: "h", default: false },
        version: { type: "boolean", short: "v", default: false },
      },
    });
  } catch (error) {
    io.stderr(`${(error as Error).message}\n`);
    return 2;
  }
  const { values } = parsed;
  if (values.version) {
    io.stdout(`${VERSION}\n`);
    return 0;
  }
  if (values.help) {
    io.stdout(HELP);
    return 0;
  }
  const kind = String(values.format);
  if (!["text", "json", "github"].includes(kind)) {
    io.stderr(`Unknown format '${kind}'\n`);
    return 2;
  }
  const level = typeof values.level === "string" ? values.level.toUpperCase() : undefined;
  if (level !== undefined && level !== "AA" && level !== "AAA") {
    io.stderr("--level must be AA or AAA\n");
    return 2;
  }
  const configPath = resolve(io.cwd, String(values.config));
  let report: ReturnType<typeof audit>;
  try {
    const input = loadConfig(configPath);
    report = audit({ ...input, ...(level ? { level: level as Level } : {}) });
  } catch (error) {
    if (!(error instanceof TokenError)) throw error;
    io.stderr(`${error.message}\n`);
    return 2;
  }
  if (kind === "json") io.stdout(formatJson(report));
  else if (kind === "github")
    io.stdout(formatGithub(report, relative(io.cwd, configPath) || String(values.config)));
  else io.stdout(formatText(report, values.all === true));
  return report.failed > 0 || report.errors > 0 ? 1 : 0;
}
