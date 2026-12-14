# Tokens Builder

## Overview

Tokens builder is a configuration script that utilizes Style Dictionary,
a design-token platform for creating and maintaining consistent design tokens across various platforms.

Overall, this script orchestrates the generation of design tokens by applying custom transformations,
filters, and formats to the specified theme configuration for multiple platforms,
facilitating a streamlined design token workflow compatible with
various output formats like SCSS, CSS, and TypeScript.

## Typography composite tokens

Tokens builder supports DTCG-style `typography` composites and serializes their values for CSS, SCSS, and TypeScript.
The `fontSize`, `lineHeight`, and `letterSpacing` values share the dimension object shape:

```json5
{
    typography: {
        headline: {
            $type: 'typography',
            $value: {
                fontSize: { value: 28, unit: 'px' },
                lineHeight: { value: 32, unit: 'px' },
                letterSpacing: { value: 0, unit: 'px' },
                fontWeight: 700,
                fontFamily: '{font.family.accent}',
                textTransform: 'initial',
                fontFeatureSettings: '"calt", "kern", "liga"'
            }
        }
    }
}
```

The `kbq/expand-typography` preprocessor expands the composite before Style Dictionary resolves references.
The `kbq-value/dimension` transform serializes `{ value, unit }` for every output platform:

```css
--kbq-typography-headline-font-size: 28px;
--kbq-typography-headline-line-height: 32px;
--kbq-typography-headline-letter-spacing: 0px;
```

A composite may be aliased whole (`"$value": "{typography.headline}"`) or may reference individual sub-properties.
The preprocessor preserves those references.

### Koobiq extensions

This is not a claim of strict DTCG conformance for the complete composite:

- `lineHeight` is an absolute dimension. DTCG `typography` instead defines it as a unitless `number` multiplier.
- `fontStyle`, `textTransform`, and `fontFeatureSettings` are Koobiq properties outside the DTCG `typography` property list.

The preprocessor accepts complete and partial composites, token references, and existing CSS dimension strings.
Invalid dimension objects fail the build with the token path instead of producing `[object Object]`.
Other Koobiq-specific sub-properties continue to expand using their property names as types.

## Motion tokens

The shared `kbq-value/motion` transform serializes DTCG 2025.10 `duration` and `cubicBezier`
values on CSS, Sass and JavaScript platforms. Duration values keep their authored unit (`ms` or `s`):

```json5
{
    duration: {
        $type: 'duration',
        quick: { $value: { value: 100, unit: 'ms' } }
    },
    easing: {
        $type: 'cubicBezier',
        enter: { $value: [0, 0, 0.38, 0.9] }
    }
}
```

These become `100ms` and `cubic-bezier(0, 0, 0.38, 0.9)` in stylesheets and CSS-ready strings in
JavaScript exports. Group types are inherited and token aliases resolve normally; CSS preserves public
references as `var(...)`. The `kbq/validate-motion` preprocessor checks motion values and typed aliases
before filters and reference resolution run, so invalid values, missing references and incompatible
aliases fail the build with their token path. Bézier x coordinates
must be within [0, 1]; y coordinates may overshoot that range. Values must be finite numbers.

See the published DTCG [duration](https://www.designtokens.org/tr/2025.10/format/#duration) and
[cubic Bézier](https://www.designtokens.org/tr/2025.10/format/#cubic-bezier) definitions.
