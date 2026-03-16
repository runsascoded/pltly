# Opacity-based fade for light/white colors

## Problem

`fadeColor` uses HSL desaturation (s→30, l→50) which produces wrong colors for light/white inputs:
- White → pink/mauve
- Light gray → blue/cyan tint

This has caused bugs in multiple consumer projects (crashes: ratio line, 12-mo avg line, homicides plot) requiring manual `fadeColor(color, { opacity })` calls as workarounds.

## Current behavior

```ts
fadeColor('#ffffff')  // → "#808080" (gray, but visually pinkish due to HSL math)
fadeColor('#e0e0e0')  // → some blue-ish tone
```

## Fix

When the input color's lightness is above a threshold (e.g. L > 70 in HSL), use opacity-based fading instead of HSL desaturation:

```ts
export function fadeColor(hex: string, opts?: FadeOptions): string {
    if (opts?.opacity !== undefined) {
        // Explicit opacity — use as-is (existing behavior)
        return rgbaString(hex, opts.opacity)
    }
    const [h, s, l] = rgbToHsl(...hexToRgb(hex))
    if (l > 70) {
        // Light colors: use opacity fade (default 0.3)
        return rgbaString(hex, 0.3)
    }
    // Dark/saturated colors: HSL desaturation (existing behavior)
    return hslToHex(h, 30, 50)
}
```

## Why opacity for light colors

HSL desaturation works well for saturated colors (red→muted red, blue→muted blue). But for near-white colors, there's no saturation to reduce, so the hue component dominates and produces unexpected tints. Opacity is the right approach for these — it fades toward the background color naturally.

## Files to change

| File | Change |
|------|--------|
| `src/plotly/fade.ts` | Add lightness check, use opacity for light colors |
