<p align="center"><img src="docs/banner.svg" alt="owl-token-contrast" width="100%"></p>

# owl-token-contrast

[![CI](https://github.com/fsinama/owl-token-contrast/actions/workflows/ci.yml/badge.svg)](https://github.com/fsinama/owl-token-contrast/actions/workflows/ci.yml)

Command-line audit of design tokens: it measures the WCAG contrast of the colour pairs you declare, in every theme, and fails the build when one is too low.

## Problem

A palette is checked once, when it is designed. Then a grey gets a little lighter, a dark theme is added, a border becomes translucent, and nobody measures again. Browser tools check one rendered page at a time, so the muted text on the secondary surface of the dark theme is found by a user, not by the team.

The colours already live in one place, the tokens. `owl-token-contrast` reads them from your CSS custom properties or your JSON token file, resolves the references between them, and checks each declared pair against the WCAG 2 minimum for its use: body text, large text, interface parts, focus rings. It runs in a second, in CI, on every theme at once.

## Quick start

```bash
npm install --save-dev github:fsinama/owl-token-contrast
```

Describe the pairs that must stay readable in `token-contrast.config.json`, next to your stylesheet:

```json
{
  "themes": {
    "light": { "source": "tokens.css", "selector": ":root" },
    "dark": { "source": "tokens.css", "selector": ":root[data-theme=\"dark\"]", "extends": "light" }
  },
  "level": "AA",
  "checks": [
    { "use": "text", "fg": ["ink", "ink-muted"], "bg": ["bg", "surface"] },
    { "use": "large-text", "fg": "accent", "bg": "bg" },
    { "use": "ui", "fg": "border", "bg": "bg" },
    { "use": "focus", "fg": "focus", "bg": ["bg", "surface"] }
  ]
}
```

```bash
npx owl-token-contrast
```

Requires Node.js 22.18 or later.

## Example

With the stylesheet of [`test/fixtures/tokens.css`](test/fixtures/tokens.css), where `--ink-muted` is too light in the light theme:

```console
$ npx owl-token-contrast
light
  FAIL  text  ink-muted on bg       3.45:1  #8a8a8a on #ffffff  needs 4.5:1 (AA text), try #777676 for ink-muted
  FAIL  text  ink-muted on surface  3.13:1  #8a8a8a on #f4f4f1  needs 4.5:1 (AA text), try #706f6f for ink-muted

16 pairs checked at level AA: 14 passed, 2 failed
$ echo $?
1
```

The suggestion is the closest colour that passes: same hue and chroma, lightness moved just far enough in OKLab.

To measure two colours without a configuration:

```console
$ npx owl-token-contrast ratio "#777" white
4.47:1
text        AA fail  AAA fail
large text  AA pass  AAA fail
ui, focus   AA pass
```

In GitHub Actions, `--format github` turns each failing pair into an annotation on the pull request:

```yaml
- run: npx owl-token-contrast --format github
```

## Architecture and configuration

```
src/
  color.ts    colour parsing, alpha blending, WCAG luminance and ratio, suggestion
  tokens.ts   custom properties from CSS, JSON token trees, reference resolution
  audit.ts    thresholds, pair by pair evaluation, ignore list
  config.ts   configuration file, themes and inheritance
  format.ts   text, JSON and GitHub Actions output
  cli.ts      options and exit codes
```

No runtime dependency.

### Themes

Each theme names a `source` file, relative to the configuration.

| Key | Applies to | Meaning |
| --- | --- | --- |
| `source` | all | A `.css` file (or any stylesheet using plain CSS custom properties) or a `.json` token file. |
| `selector` | CSS | Selector of the rule that declares the theme. Default `:root`. Quotes and spacing do not matter, and one selector of a list is enough. |
| `media` | CSS | Text the enclosing `@media` must contain, for instance `prefers-color-scheme: dark`. Without it, only rules outside any at-rule are read. |
| `path` | JSON | Dotted path of the subtree to read, for instance `color.dark`. |
| `extends` | all | Another theme whose tokens are inherited, then overridden. |

In CSS, `--ink` is the token `ink`. In JSON, names are joined with dots (`text.muted`); the Design Tokens Community Group format (`$value`), Style Dictionary (`value`) and plain nested strings are read.

`var(--name)`, `var(--name, fallback)` and `{name}` references are followed. Colours can be written in hex (3, 4, 6 or 8 digits), `rgb()`, `hsl()`, `oklab()`, `oklch()` or as a CSS named colour. Values built with `calc()`, `color-mix()` or relative colour syntax are reported as unreadable instead of being guessed.

### Checks

Every `fg` is tested on every `bg`, in every theme.

| `use` | AA | AAA | WCAG criterion |
| --- | --- | --- | --- |
| `text` | 4.5:1 | 7:1 | 1.4.3, 1.4.6 |
| `large-text` (24 px, or 18.66 px bold, and above) | 3:1 | 4.5:1 | 1.4.3, 1.4.6 |
| `ui` (borders of inputs, icons, states) | 3:1 | 3:1 | 1.4.11 |
| `focus` (focus indicator against what surrounds it) | 3:1 | 3:1 | 1.4.11 |

- `level` on a check overrides the level of the run.
- A translucent foreground is blended with its background before it is measured. A translucent background needs `"over": "<token>"`, the opaque token underneath.
- Ratios are cut to two decimals, never rounded up: 4.499 is not 4.5.

### Accepted exceptions

```json
{
  "ignore": [
    { "theme": "light", "fg": "ink-muted", "bg": "surface", "reason": "Disabled fields only, exempt under 1.4.3" }
  ]
}
```

An ignored pair is still measured and listed, with its reason. An entry that no longer matches a failing pair is reported as unused, so the list does not outlive the problem. Without `theme`, the entry applies to every theme.

### Command line

```
owl-token-contrast [options]
owl-token-contrast ratio <foreground> <background>

  -c, --config <file>   Configuration file (default: token-contrast.config.json)
  -l, --level <level>   AA or AAA, overrides the configuration
  -f, --format <kind>   text (default), json or github
  -a, --all             List the passing pairs too
```

Exit codes: `0` every pair passes or is ignored, `1` a pair fails or cannot be read, `2` usage or configuration error.

### Library

```ts
import { audit, loadConfig, parseColor, contrast } from "owl-token-contrast";

const report = audit(loadConfig("token-contrast.config.json"));
console.log(report.failed, report.results);

const grey = parseColor("#777");
const white = parseColor("white");
if (grey && white) console.log(contrast(grey, white)); // 4.478...
```

### Limits

The tool measures the pairs you declare: it does not know which colours end up on top of each other on a page. It implements the WCAG 2 contrast formula, not APCA. Gradients and images are out of scope.

### Development

```bash
npm install
npm test        # node --test
npm run lint    # biome and tsc
npm run build
```

## License

MIT. See [LICENSE](LICENSE).
