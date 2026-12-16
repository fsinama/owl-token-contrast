import { composite, contrast, parseColor, type Rgba, suggest, toHex } from "./color.ts";
import { resolveToken, TokenError, type TokenMap } from "./tokens.ts";

export const VERSION = "0.1.0";

export type Level = "AA" | "AAA";
export type Use = "text" | "large-text" | "ui" | "focus";

/**
 * Minimum ratios. Text: WCAG 1.4.3 (AA) and 1.4.6 (AAA). Interface parts and
 * focus indicators: 1.4.11, which has a single level.
 */
export const THRESHOLDS: Record<Use, Record<Level, number>> = {
  text: { AA: 4.5, AAA: 7 },
  "large-text": { AA: 3, AAA: 4.5 },
  ui: { AA: 3, AAA: 3 },
  focus: { AA: 3, AAA: 3 },
};

export interface Check {
  use: Use;
  /** One token or several: every foreground is tested on every background. */
  fg: string | string[];
  bg: string | string[];
  /** Opaque token under a translucent background. */
  over?: string;
  /** Overrides the level of the run for this check. */
  level?: Level;
}

export interface Ignore {
  theme?: string;
  fg: string;
  bg: string;
  reason: string;
}

export interface AuditInput {
  /** Tokens of each theme, by theme name. */
  themes: Record<string, TokenMap>;
  checks: Check[];
  level?: Level;
  ignore?: Ignore[];
}

export interface Result {
  theme: string;
  use: Use;
  fg: string;
  bg: string;
  status: "pass" | "fail" | "ignored" | "error";
  /** Contrast ratio, cut (not rounded) to two decimals. */
  ratio?: number;
  required: number;
  level: Level;
  fgColor?: string;
  bgColor?: string;
  /** Closest foreground that would pass, when the pair fails. */
  suggestion?: string;
  message?: string;
}

export interface Report {
  level: Level;
  results: Result[];
  passed: number;
  failed: number;
  ignored: number;
  errors: number;
  /** Ignore entries that matched no failing pair: they can be removed. */
  unusedIgnores: Ignore[];
}

const list = (value: string | string[]): string[] => (Array.isArray(value) ? value : [value]);

function colorOf(name: string, tokens: TokenMap): Rgba {
  const value = resolveToken(name, tokens);
  const color = parseColor(value);
  if (!color) throw new TokenError(`token '${name}' is not a colour this tool can read: ${value}`);
  return color;
}

export function audit(input: AuditInput): Report {
  const level = input.level ?? "AA";
  const ignores = input.ignore ?? [];
  const used = new Set<Ignore>();
  const results: Result[] = [];

  for (const [theme, tokens] of Object.entries(input.themes)) {
    for (const check of input.checks) {
      const checkLevel = check.level ?? level;
      const required = THRESHOLDS[check.use][checkLevel];
      for (const bg of list(check.bg)) {
        for (const fg of list(check.fg)) {
          const base = { theme, use: check.use, fg, bg, required, level: checkLevel };
          try {
            let background = colorOf(bg, tokens);
            if (background.a < 1) {
              if (!check.over) {
                throw new TokenError(
                  `background '${bg}' is translucent: name the token under it with "over"`,
                );
              }
              const under = colorOf(check.over, tokens);
              if (under.a < 1)
                throw new TokenError(`'${check.over}' must be opaque to serve as "over"`);
              background = composite(background, under);
            }
            const foreground = colorOf(fg, tokens);
            const exact = contrast(foreground, background);
            // Cut instead of rounding: 4.499 must not be reported, or accepted, as 4.5.
            const ratio = Math.floor(exact * 100) / 100;
            const colors = { ratio, fgColor: toHex(foreground), bgColor: toHex(background) };
            if (exact >= required) {
              results.push({ ...base, ...colors, status: "pass" });
              continue;
            }
            const ignore = ignores.find(
              (entry) =>
                entry.fg === fg &&
                entry.bg === bg &&
                (entry.theme === undefined || entry.theme === theme),
            );
            if (ignore) {
              used.add(ignore);
              results.push({ ...base, ...colors, status: "ignored", message: ignore.reason });
              continue;
            }
            const better = suggest(foreground, background, required);
            results.push({
              ...base,
              ...colors,
              status: "fail",
              ...(better ? { suggestion: toHex(better) } : {}),
            });
          } catch (error) {
            if (!(error instanceof TokenError)) throw error;
            results.push({ ...base, status: "error", message: error.message });
          }
        }
      }
    }
  }
  const count = (status: Result["status"]): number =>
    results.filter((result) => result.status === status).length;
  return {
    level,
    results,
    passed: count("pass"),
    failed: count("fail"),
    ignored: count("ignored"),
    errors: count("error"),
    unusedIgnores: ignores.filter((entry) => !used.has(entry)),
  };
}
