import { fileHeader } from 'style-dictionary/utils';
import { hasValue } from '../filters/has-value.js';

export const LOCALE_GROUPS = new Set(['zh-CN', 'fa-IR']);
export const PRESET_NAME_PATTERN = /^[a-z][a-z0-9-]*$/;

/**
 * Public typography presets of a group, derived from the expanded token dictionary.
 *
 * After `kbq/expand-typography` every preset sub-property is its own token:
 * `['typography', '<preset>', '<subProperty>']` (or `['md-typography', ...]`). Locale overrides
 * are excluded both by the path-length check and explicitly by group name, so a direct token
 * under `typography.zh-CN.<prop>` is never mistaken for a preset.
 *
 * Null-valued tokens are skipped and presets with no valued properties are omitted. Keys at both
 * levels are sorted so the generated files are deterministic.
 */
export const collectPresets = (tokens, group) => {
    const presets = new Map();

    for (const token of tokens) {
        if (!token.path || token.path.length !== 3 || token.path[0] !== group) continue;

        const [, preset, property] = token.path;

        if (LOCALE_GROUPS.has(preset)) continue;

        if (!PRESET_NAME_PATTERN.test(preset)) {
            throw new Error(
                `Unsafe typography preset name ${JSON.stringify(preset)} at ${token.path.join('.')}: ` +
                    `expected to match ${PRESET_NAME_PATTERN}`
            );
        }

        if (!hasValue(token)) continue;

        const value = '$value' in token ? token.$value : token.value;

        if (!presets.has(preset)) presets.set(preset, new Map());

        presets.get(preset).set(property, value);
    }

    return Object.fromEntries(
        [...presets.keys()]
            .sort()
            .map((preset) => [
                preset,
                Object.fromEntries(
                    [...presets.get(preset).keys()].sort().map((key) => [key, presets.get(preset).get(key)])
                )
            ])
    );
};

export const collectTypographyPresets = (tokens) => collectPresets(tokens, 'typography');

const json = (presets) => JSON.stringify(presets, null, 2);

const tsLiteral = (value, path) => {
    if (typeof value === 'string') return JSON.stringify(value);
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    if (value === null) return 'null';

    throw new Error(`Unsupported typography preset value at ${path}: ${JSON.stringify(value)}`);
};

const renderDts = (presets) => {
    const lines = ['export declare const TypographyPresets: {'];

    for (const [name, properties] of Object.entries(presets)) {
        lines.push(`  readonly ${JSON.stringify(name)}: {`);

        for (const [property, value] of Object.entries(properties)) {
            lines.push(`    readonly ${JSON.stringify(property)}: ${tsLiteral(value, `${name}.${property}`)};`);
        }

        lines.push('  };');
    }

    lines.push('};');
    lines.push('export type TypographyPreset = keyof typeof TypographyPresets;');

    return lines.join('\n') + '\n';
};

const renderers = {
    esm: (presets) => `export const TypographyPresets = ${json(presets)};\n`,
    cjs: (presets) => `module.exports = { TypographyPresets: ${json(presets)} };\n`,
    dts: renderDts
};

export default (StyleDictionary) => {
    for (const [kind, render] of Object.entries(renderers)) {
        StyleDictionary.registerFormat({
            name: `kbq-js/typography-presets-${kind}`,
            format: async function ({ dictionary, file }) {
                const presets = collectTypographyPresets(dictionary.allTokens);

                return (await fileHeader({ file })) + render(presets);
            }
        });
    }
};
