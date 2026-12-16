import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { AuditInput, Check, Ignore, Level, Use } from "./audit.ts";
import { readCssTokens, readJsonTokens, TokenError, type TokenMap } from "./tokens.ts";

export interface ThemeSource {
  /** Path of a CSS or JSON file, relative to the configuration file. */
  source: string;
  /** CSS: selector of the rule holding the tokens. Default `:root`. */
  selector?: string;
  /** CSS: text the enclosing @media must contain. */
  media?: string;
  /** JSON: dot path of the subtree to read. */
  path?: string;
  /** Name of a theme whose tokens this one starts from, as the cascade does for an overriding selector. */
  extends?: string;
}

export interface Config {
  themes: Record<string, ThemeSource>;
  level?: Level;
  checks: Check[];
  ignore?: Ignore[];
}

export const CONFIG_FILE = "token-contrast.config.json";

const USES: Use[] = ["text", "large-text", "ui", "focus"];

const isNames = (value: unknown): value is string | string[] =>
  (typeof value === "string" && value !== "") ||
  (Array.isArray(value) &&
    value.length > 0 &&
    value.every((item) => typeof item === "string" && item !== ""));

/** Checks the shape of a configuration and returns it typed, or throws a TokenError. */
export function validateConfig(raw: unknown): Config {
  const fail = (message: string): never => {
    throw new TokenError(`invalid configuration: ${message}`);
  };
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    return fail("it must be a JSON object");
  const config = raw as Record<string, unknown>;
  const themes = config.themes;
  if (typeof themes !== "object" || themes === null || Object.keys(themes).length === 0) {
    return fail('"themes" must name at least one theme');
  }
  for (const [name, theme] of Object.entries(themes as Record<string, unknown>)) {
    const source = (theme as ThemeSource | null)?.source;
    if (typeof source !== "string" || source === "") fail(`theme "${name}" needs a "source" file`);
    const parent = (theme as ThemeSource).extends;
    if (parent !== undefined && !(parent in (themes as object)))
      fail(`theme "${name}" extends unknown theme "${parent}"`);
  }
  if (config.level !== undefined && config.level !== "AA" && config.level !== "AAA")
    fail('"level" must be "AA" or "AAA"');
  if (!Array.isArray(config.checks) || config.checks.length === 0)
    return fail('"checks" must list at least one check');
  config.checks.forEach((check: Partial<Check> | null, index: number) => {
    const where = `checks[${index}]`;
    if (!check || !USES.includes(check.use as Use))
      fail(`${where}.use must be one of ${USES.join(", ")}`);
    if (!isNames(check?.fg) || !isNames(check?.bg))
      fail(`${where} needs "fg" and "bg" token names`);
    if (check?.level !== undefined && check.level !== "AA" && check.level !== "AAA")
      fail(`${where}.level must be "AA" or "AAA"`);
  });
  for (const [index, entry] of ((config.ignore as Partial<Ignore>[] | undefined) ?? []).entries()) {
    if (!entry?.fg || !entry.bg || !entry.reason)
      fail(`ignore[${index}] needs "fg", "bg" and a "reason"`);
  }
  return config as unknown as Config;
}

function loadTheme(name: string, config: Config, directory: string, loading: string[]): TokenMap {
  if (loading.includes(name))
    throw new TokenError(`themes extend each other in a loop: ${[...loading, name].join(" -> ")}`);
  const theme = config.themes[name] as ThemeSource;
  const file = resolve(directory, theme.source);
  if (!existsSync(file)) throw new TokenError(`theme "${name}": file '${theme.source}' not found`);
  const content = readFileSync(file, "utf8");
  let own: TokenMap;
  try {
    own = file.toLowerCase().endsWith(".json")
      ? readJsonTokens(JSON.parse(content), theme.path)
      : readCssTokens(content, {
          selector: theme.selector ?? ":root",
          ...(theme.media ? { media: theme.media } : {}),
        });
  } catch (error) {
    throw new TokenError(`theme "${name}": ${(error as Error).message}`);
  }
  if (!theme.extends) return own;
  return new Map([...loadTheme(theme.extends, config, directory, [...loading, name]), ...own]);
}

/** Reads the configuration file and the token files it points to. */
export function loadConfig(path: string): AuditInput {
  if (!existsSync(path)) throw new TokenError(`configuration file '${path}' not found`);
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new TokenError(`'${path}' is not valid JSON: ${(error as Error).message}`);
  }
  const config = validateConfig(raw);
  const themes: Record<string, TokenMap> = {};
  for (const name of Object.keys(config.themes))
    themes[name] = loadTheme(name, config, dirname(resolve(path)), []);
  return {
    themes,
    checks: config.checks,
    ...(config.level ? { level: config.level } : {}),
    ...(config.ignore ? { ignore: config.ignore } : {}),
  };
}
