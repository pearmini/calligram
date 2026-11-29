/**
 * Resolves the font from the options, preferring an explicit value, then the font a supplied
 * `prepared` was measured at, then the defaults.
 *
 * Falling straight through to the defaults is wrong when the caller passes `prepared` and omits
 * `fontSize`: the glyph widths were measured at one size while the layout reports, spaces and
 * offsets by another.
 */
export function resolveFont({fontSize, fontFamily, fontStyle, fontVariant, fontWeight}, prepared) {
  return {
    fontSize: fontSize ?? prepared?.fontSize ?? 16,
    fontFamily: fontFamily ?? prepared?.fontFamily ?? "Inter",
    fontStyle: fontStyle ?? prepared?.fontStyle ?? "normal",
    fontVariant: fontVariant ?? prepared?.fontVariant ?? "normal",
    fontWeight: fontWeight ?? prepared?.fontWeight ?? "normal",
  };
}
