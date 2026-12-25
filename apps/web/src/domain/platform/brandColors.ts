/** Colour sums for the branding (domain/platform/brand.ts): from one chosen colour, a scale that stays readable everywhere the app uses it. */
type Rgb = [number, number, number];
const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];
/** The darkest page colour that brand text sits on (the sign-in panel, the admin rail). */
const NIGHT: Rgb = [15, 23, 42];

const parse = (h: string): Rgb => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const format = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as Rgb;

function luminance(c: Rgb): number {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const ratio = (a: Rgb, b: Rgb) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

/** WCAG contrast between two #rrggbb colours. */
export const contrast = (a: string, b: string) => ratio(parse(a), parse(b));

/** `c`, moved towards `to` only as far as it takes to reach `least` contrast with `on`. */
function until(c: Rgb, to: Rgb, on: Rgb, least: number): Rgb {
  for (let t = 0; t < 1; t += 0.01) {
    const at = mix(c, to, t);
    if (ratio(at, on) >= least) return at;
  }
  return to;
}

/** The colour as chosen when white text can be read on it, else the nearest darker one where it can. */
export const readableOn = (h: string) => format(until(parse(h), BLACK, WHITE, 5.2));

export type Scale = Record<50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900, string>;

/**
 * The app's ten steps from one colour. 500 to 900 carry white text and are read as text on white and on the two palest
 * steps; 200 to 400 are read on the dark surfaces.
 */
export function scaleOf(main: string): Scale {
  const base = parse(readableOn(main));
  const darker = (least: number, step: number) => until(mix(base, BLACK, step), BLACK, WHITE, least);
  return {
    50: format(mix(base, WHITE, 0.94)),
    100: format(mix(base, WHITE, 0.88)),
    200: format(until(mix(base, WHITE, 0.72), WHITE, NIGHT, 7)),
    300: format(until(mix(base, WHITE, 0.52), WHITE, NIGHT, 4.6)),
    400: format(until(mix(base, WHITE, 0.24), WHITE, NIGHT, 3)),
    500: format(base),
    600: format(darker(6.6, 0.12)),
    700: format(darker(8.6, 0.26)),
    800: format(darker(11, 0.4)),
    900: format(darker(14.5, 0.62)),
  };
}
