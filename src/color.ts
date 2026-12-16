/** sRGB colour with channels from 0 to 1. */
export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

const NAMED: Record<string, string> = {
  aliceblue: "f0f8ff",
  antiquewhite: "faebd7",
  aqua: "00ffff",
  aquamarine: "7fffd4",
  azure: "f0ffff",
  beige: "f5f5dc",
  bisque: "ffe4c4",
  black: "000000",
  blanchedalmond: "ffebcd",
  blue: "0000ff",
  blueviolet: "8a2be2",
  brown: "a52a2a",
  burlywood: "deb887",
  cadetblue: "5f9ea0",
  chartreuse: "7fff00",
  chocolate: "d2691e",
  coral: "ff7f50",
  cornflowerblue: "6495ed",
  cornsilk: "fff8dc",
  crimson: "dc143c",
  cyan: "00ffff",
  darkblue: "00008b",
  darkcyan: "008b8b",
  darkgoldenrod: "b8860b",
  darkgray: "a9a9a9",
  darkgreen: "006400",
  darkgrey: "a9a9a9",
  darkkhaki: "bdb76b",
  darkmagenta: "8b008b",
  darkolivegreen: "556b2f",
  darkorange: "ff8c00",
  darkorchid: "9932cc",
  darkred: "8b0000",
  darksalmon: "e9967a",
  darkseagreen: "8fbc8f",
  darkslateblue: "483d8b",
  darkslategray: "2f4f4f",
  darkslategrey: "2f4f4f",
  darkturquoise: "00ced1",
  darkviolet: "9400d3",
  deeppink: "ff1493",
  deepskyblue: "00bfff",
  dimgray: "696969",
  dimgrey: "696969",
  dodgerblue: "1e90ff",
  firebrick: "b22222",
  floralwhite: "fffaf0",
  forestgreen: "228b22",
  fuchsia: "ff00ff",
  gainsboro: "dcdcdc",
  ghostwhite: "f8f8ff",
  gold: "ffd700",
  goldenrod: "daa520",
  gray: "808080",
  green: "008000",
  greenyellow: "adff2f",
  grey: "808080",
  honeydew: "f0fff0",
  hotpink: "ff69b4",
  indianred: "cd5c5c",
  indigo: "4b0082",
  ivory: "fffff0",
  khaki: "f0e68c",
  lavender: "e6e6fa",
  lavenderblush: "fff0f5",
  lawngreen: "7cfc00",
  lemonchiffon: "fffacd",
  lightblue: "add8e6",
  lightcoral: "f08080",
  lightcyan: "e0ffff",
  lightgoldenrodyellow: "fafad2",
  lightgray: "d3d3d3",
  lightgreen: "90ee90",
  lightgrey: "d3d3d3",
  lightpink: "ffb6c1",
  lightsalmon: "ffa07a",
  lightseagreen: "20b2aa",
  lightskyblue: "87cefa",
  lightslategray: "778899",
  lightslategrey: "778899",
  lightsteelblue: "b0c4de",
  lightyellow: "ffffe0",
  lime: "00ff00",
  limegreen: "32cd32",
  linen: "faf0e6",
  magenta: "ff00ff",
  maroon: "800000",
  mediumaquamarine: "66cdaa",
  mediumblue: "0000cd",
  mediumorchid: "ba55d3",
  mediumpurple: "9370db",
  mediumseagreen: "3cb371",
  mediumslateblue: "7b68ee",
  mediumspringgreen: "00fa9a",
  mediumturquoise: "48d1cc",
  mediumvioletred: "c71585",
  midnightblue: "191970",
  mintcream: "f5fffa",
  mistyrose: "ffe4e1",
  moccasin: "ffe4b5",
  navajowhite: "ffdead",
  navy: "000080",
  oldlace: "fdf5e6",
  olive: "808000",
  olivedrab: "6b8e23",
  orange: "ffa500",
  orangered: "ff4500",
  orchid: "da70d6",
  palegoldenrod: "eee8aa",
  palegreen: "98fb98",
  paleturquoise: "afeeee",
  palevioletred: "db7093",
  papayawhip: "ffefd5",
  peachpuff: "ffdab9",
  peru: "cd853f",
  pink: "ffc0cb",
  plum: "dda0dd",
  powderblue: "b0e0e6",
  purple: "800080",
  rebeccapurple: "663399",
  red: "ff0000",
  rosybrown: "bc8f8f",
  royalblue: "4169e1",
  saddlebrown: "8b4513",
  salmon: "fa8072",
  sandybrown: "f4a460",
  seagreen: "2e8b57",
  seashell: "fff5ee",
  sienna: "a0522d",
  silver: "c0c0c0",
  skyblue: "87ceeb",
  slateblue: "6a5acd",
  slategray: "708090",
  slategrey: "708090",
  snow: "fffafa",
  springgreen: "00ff7f",
  steelblue: "4682b4",
  tan: "d2b48c",
  teal: "008080",
  thistle: "d8bfd8",
  tomato: "ff6347",
  turquoise: "40e0d0",
  violet: "ee82ee",
  wheat: "f5deb3",
  white: "ffffff",
  whitesmoke: "f5f5f5",
  yellow: "ffff00",
  yellowgreen: "9acd32",
};

const clamp = (value: number, min = 0, max = 1): number => Math.min(max, Math.max(min, value));

function hex(digits: string): Rgba | null {
  if (!/^([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(digits)) return null;
  const full = digits.length <= 4 ? [...digits].map((digit) => digit + digit).join("") : digits;
  const channel = (index: number): number =>
    Number.parseInt(full.slice(index, index + 2), 16) / 255;
  return { r: channel(0), g: channel(2), b: channel(4), a: full.length === 8 ? channel(6) : 1 };
}

/** Reads "50%", "0.5" or "none" against a reference value for 100%. */
function component(token: string, percentOf: number): number | null {
  if (token === "none") return 0;
  const match = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(%?)$/i.exec(token);
  if (!match) return null;
  return match[2] === "%" ? (Number(match[1]) / 100) * percentOf : Number(match[1]);
}

function hue(token: string): number | null {
  if (token === "none") return 0;
  const match = /^([+-]?(?:\d+\.?\d*|\.\d+))(deg|grad|rad|turn)?$/i.exec(token);
  if (!match) return null;
  const value = Number(match[1]);
  const unit = (match[2] ?? "deg").toLowerCase();
  const degrees =
    unit === "grad"
      ? value * 0.9
      : unit === "rad"
        ? (value * 180) / Math.PI
        : unit === "turn"
          ? value * 360
          : value;
  return ((degrees % 360) + 360) % 360;
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const f = (n: number): number => {
    const k = (n + h / 30) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}

const linearToSrgb = (value: number): number =>
  value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;
const srgbToLinear = (value: number): number =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;

/** OKLab to sRGB, clipped to the gamut. */
export function oklabToRgb(l: number, a: number, b: number): [number, number, number] {
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    clamp(linearToSrgb(4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_)),
    clamp(linearToSrgb(-1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_)),
    clamp(linearToSrgb(-0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_)),
  ];
}

export function rgbToOklab(color: Rgba): [number, number, number] {
  const [r, g, b] = [srgbToLinear(color.r), srgbToLinear(color.g), srgbToLinear(color.b)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/**
 * Parses a CSS colour: hex, named, rgb(), hsl(), oklab(), oklch(), transparent.
 * Returns null for anything else (gradients, color-mix(), currentColor...).
 */
export function parseColor(input: string): Rgba | null {
  const text = input.trim().toLowerCase();
  if (text === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
  if (text.startsWith("#")) return hex(text.slice(1));
  if (NAMED[text]) return hex(NAMED[text]);

  const call = /^(rgba?|hsla?|oklab|oklch)\(\s*([^()]*?)\s*\)$/.exec(text);
  if (!call) return null;
  const name = call[1] as string;
  const [channels = "", alphaPart] = (call[2] as string).split("/").map((part) => part.trim());
  const parts = channels.split(/[\s,]+/).filter((part) => part !== "");
  let alphaToken = alphaPart;
  if (alphaToken === undefined && parts.length === 4) alphaToken = parts.pop();
  if (parts.length !== 3) return null;
  const alpha = alphaToken === undefined ? 1 : component(alphaToken, 1);
  if (alpha === null) return null;
  const [first, second, third] = parts as [string, string, string];
  const a = clamp(alpha);

  if (name.startsWith("rgb")) {
    const values = [first, second, third].map((part) => component(part, 255));
    if (values.some((value) => value === null)) return null;
    const [r, g, b] = values as [number, number, number];
    return { r: clamp(r / 255), g: clamp(g / 255), b: clamp(b / 255), a };
  }
  if (name.startsWith("hsl")) {
    const h = hue(first);
    const s = component(second.endsWith("%") ? second : `${second}%`, 1);
    const l = component(third.endsWith("%") ? third : `${third}%`, 1);
    if (h === null || s === null || l === null) return null;
    const [r, g, b] = hslToRgb(h, clamp(s), clamp(l));
    return { r: clamp(r), g: clamp(g), b: clamp(b), a };
  }
  const lightness = component(first, 1);
  if (lightness === null) return null;
  if (name === "oklab") {
    const [x, y] = [component(second, 0.4), component(third, 0.4)];
    if (x === null || y === null) return null;
    const [r, g, b] = oklabToRgb(clamp(lightness), x, y);
    return { r, g, b, a };
  }
  const chroma = component(second, 0.4);
  const angle = hue(third);
  if (chroma === null || angle === null) return null;
  const radians = (angle * Math.PI) / 180;
  const [r, g, b] = oklabToRgb(
    clamp(lightness),
    Math.max(0, chroma) * Math.cos(radians),
    Math.max(0, chroma) * Math.sin(radians),
  );
  return { r, g, b, a };
}

/** Lays a translucent colour over an opaque one. */
export function composite(top: Rgba, under: Rgba): Rgba {
  const mix = (a: number, b: number): number => a * top.a + b * (1 - top.a);
  return { r: mix(top.r, under.r), g: mix(top.g, under.g), b: mix(top.b, under.b), a: 1 };
}

/** WCAG 2 relative luminance of an opaque colour. */
export function luminance(color: Rgba): number {
  // WCAG 2.x uses 0.03928 here; the sRGB standard says 0.04045. Both give the same result for 8-bit colours.
  const linear = (value: number): number =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  return 0.2126 * linear(color.r) + 0.7152 * linear(color.g) + 0.0722 * linear(color.b);
}

/** WCAG 2 contrast ratio, from 1 to 21. A translucent foreground is laid over the background first. */
export function contrast(foreground: Rgba, background: Rgba): number {
  const front = foreground.a < 1 ? composite(foreground, background) : foreground;
  const [a, b] = [luminance(front), luminance(background)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export function toHex(color: Rgba): string {
  const channel = (value: number): string =>
    Math.round(clamp(value) * 255)
      .toString(16)
      .padStart(2, "0");
  const alpha = color.a < 1 ? channel(color.a) : "";
  return `#${channel(color.r)}${channel(color.g)}${channel(color.b)}${alpha}`;
}

/**
 * Closest colour to `foreground`, same hue and chroma, that reaches `target`
 * against `background`. Moves the OKLab lightness the shorter way. Returns
 * null when neither black nor white side can reach the target.
 */
export function suggest(foreground: Rgba, background: Rgba, target: number): Rgba | null {
  const [l, a, b] = rgbToOklab(foreground.a < 1 ? composite(foreground, background) : foreground);
  const at = (lightness: number): Rgba => {
    const [r, g, bl] = oklabToRgb(lightness, a, b);
    // Compare what will be written: an 8-bit hex value.
    return {
      r: Math.round(r * 255) / 255,
      g: Math.round(g * 255) / 255,
      b: Math.round(bl * 255) / 255,
      a: 1,
    };
  };
  const search = (limit: number): { color: Rgba; distance: number } | null => {
    if (contrast(at(limit), background) < target) return null;
    let [failing, passing] = [l, limit];
    for (let step = 0; step < 40; step++) {
      const middle = (failing + passing) / 2;
      if (contrast(at(middle), background) >= target) passing = middle;
      else failing = middle;
    }
    return { color: at(passing), distance: Math.abs(passing - l) };
  };
  const options = [search(0), search(1)].filter((option) => option !== null);
  if (options.length === 0) return null;
  return options.reduce((best, option) => (option.distance < best.distance ? option : best)).color;
}
