export class TokenError extends Error {
  override name = "TokenError";
}

/** Raw token values by name, before references are resolved. */
export type TokenMap = Map<string, string>;

export interface CssSelection {
  /** Selector of the rule that holds the theme, for instance `:root` or `:root[data-theme="dark"]`. */
  selector: string;
  /** Text the enclosing @media or @supports must contain, for instance `prefers-color-scheme: dark`. */
  media?: string;
}

const normaliseSelector = (selector: string): string =>
  selector
    .replace(/\s+/g, " ")
    .replace(/\s*([>+~,=[\]()])\s*/g, "$1")
    .replace(/'/g, '"')
    .replace(/\[([^\]=]+)=([^"\]]+)\]/g, '[$1="$2"]')
    .trim()
    .toLowerCase();

/**
 * Reads the custom properties of the rules matching the selection. A later
 * declaration overrides an earlier one, as in the cascade. Names lose their
 * leading dashes: `--ink` becomes `ink`.
 */
export function readCssTokens(css: string, selection: CssSelection): TokenMap {
  const tokens: TokenMap = new Map();
  const source = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const wanted = normaliseSelector(selection.selector);
  const media = selection.media?.replace(/\s+/g, " ").toLowerCase();
  const preludes: string[] = [];
  let start = 0;
  let quote: string | null = null;
  let matched = false;

  const declarations = (body: string): void => {
    for (const match of body.matchAll(/(?:^|;)\s*--([\w-]+)\s*:\s*([^;]+)/g)) {
      tokens.set(match[1] as string, (match[2] as string).replace(/!important\s*$/i, "").trim());
    }
  };
  const applies = (): boolean => {
    const rule = preludes[preludes.length - 1] ?? "";
    const conditions = preludes.slice(0, -1).filter((prelude) => prelude.startsWith("@"));
    const selectors = rule.split(",").map(normaliseSelector);
    if (rule.startsWith("@") || !selectors.includes(wanted)) return false;
    const context = conditions.join(" ").replace(/\s+/g, " ").toLowerCase();
    return media === undefined ? conditions.length === 0 : context.includes(media);
  };

  for (let index = 0; index < source.length; index++) {
    const char = source[index] as string;
    if (quote) {
      if (char === "\\") index++;
      else if (char === quote) quote = null;
    } else if (char === '"' || char === "'") quote = char;
    else if (char === "{") {
      preludes.push(source.slice(start, index).split(";").pop()?.trim() ?? "");
      start = index + 1;
    } else if (char === "}") {
      if (preludes.length === 0) throw new TokenError("unbalanced '}' in the stylesheet");
      if (applies()) {
        matched = true;
        declarations(source.slice(start, index));
      }
      preludes.pop();
      start = index + 1;
    }
  }
  if (preludes.length > 0) throw new TokenError("unclosed '{' in the stylesheet");
  if (!matched) {
    throw new TokenError(
      `no rule matches selector '${selection.selector}'${media ? ` inside @media (${selection.media})` : ""}`,
    );
  }
  return tokens;
}

/**
 * Flattens a JSON token tree. Supports the Design Tokens Community Group
 * format (`$value`), Style Dictionary (`value`) and plain nested strings.
 * Names are joined with dots: `{ "text": { "muted": ... } }` gives `text.muted`.
 */
export function readJsonTokens(json: unknown, path?: string): TokenMap {
  let node: unknown = json;
  for (const key of path ? path.split(".") : []) {
    node =
      typeof node === "object" && node !== null
        ? (node as Record<string, unknown>)[key]
        : undefined;
    if (node === undefined) throw new TokenError(`path '${path}' does not exist in the token file`);
  }
  const tokens: TokenMap = new Map();
  const walk = (value: unknown, name: string): void => {
    if (typeof value === "string") {
      if (name !== "") tokens.set(name, value);
      return;
    }
    if (typeof value !== "object" || value === null || Array.isArray(value)) return;
    const record = value as Record<string, unknown>;
    const leaf = record.$value ?? record.value;
    if (typeof leaf === "string") {
      tokens.set(name, leaf);
      return;
    }
    for (const [key, child] of Object.entries(record)) {
      if (!key.startsWith("$")) walk(child, name === "" ? key : `${name}.${key}`);
    }
  };
  walk(node, "");
  return tokens;
}

/**
 * Follows `var(--name)`, `var(--name, fallback)` and `{name}` references down
 * to a literal value. Throws on an unknown name or on a cycle.
 */
export function resolveToken(name: string, tokens: TokenMap, seen: string[] = []): string {
  if (seen.includes(name))
    throw new TokenError(`circular reference: ${[...seen, name].join(" -> ")}`);
  const raw = tokens.get(name);
  if (raw === undefined) throw new TokenError(`token '${name}' is not defined`);
  const value = raw.trim();
  const reference =
    /^var\(\s*--([\w-]+)\s*(?:,\s*(.+))?\)$/.exec(value) ?? /^\{([\w.-]+)\}$/.exec(value);
  if (!reference) return value;
  const target = reference[1] as string;
  if (!tokens.has(target) && reference[2] !== undefined) return reference[2].trim();
  return resolveToken(target, tokens, [...seen, name]);
}
