import { fileHeader } from 'style-dictionary/utils';
import { collectPresets } from './typography-presets.js';

// Mirrors angular-components' `kbq-typography-level-to-styles-css-variables` mixin order.
// Properties a preset does not define are omitted; any extra ones follow alphabetically.
const CANONICAL_PROPERTIES = [
    'fontSize',
    'fontStyle',
    'fontWeight',
    'lineHeight',
    'fontFamily',
    'textTransform',
    'fontFeatureSettings',
    'letterSpacing'
];

const toKebab = (key) => key.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();

export const collectPresetNames = (tokens, group) => Object.keys(collectPresets(tokens, group));

const orderedProperties = (properties) => {
    const present = new Set(Object.keys(properties));
    const canonical = CANONICAL_PROPERTIES.filter((property) => present.has(property));
    const extras = [...present].filter((property) => !CANONICAL_PROPERTIES.includes(property)).sort();

    return [...canonical, ...extras];
};

const declarations = (group, name, properties) =>
    orderedProperties(properties).map((property) => {
        const cssProperty = toKebab(property);

        return `${cssProperty}: var(--kbq-${group}-${name}-${cssProperty});`;
    });

const renderCssRules = (presets, group) =>
    Object.entries(presets)
        .map(([name, properties]) => {
            const lines = declarations(group, name, properties);

            return [`.kbq-${name} {`, ...lines.map((line) => `  ${line}`), '}'].join('\n');
        })
        .join('\n\n');

const renderCss = (presets, group) => {
    const rules = renderCssRules(presets, group);

    return rules ? rules + '\n' : '';
};

const renderScssRules = (presets, group) =>
    Object.entries(presets)
        .map(([name, properties]) => {
            const lines = declarations(group, name, properties);

            return [`  .#{$prefix}${name} {`, ...lines.map((line) => `    ${line}`), '  }'].join('\n');
        })
        .join('\n\n');

const renderScss = (groups) =>
    groups
        .map(({ mixin, presets, group }) => {
            const rules = renderScssRules(presets, group);

            return rules
                ? [`@mixin ${mixin}($prefix: 'kbq-') {`, rules, '}'].join('\n')
                : `@mixin ${mixin}($prefix: 'kbq-') {\n}`;
        })
        .join('\n\n') + '\n';

export default (StyleDictionary) => {
    StyleDictionary.registerFormat({
        name: 'kbq-css/typography-classes',
        format: async function ({ dictionary, file }) {
            const presets = collectPresets(dictionary.allTokens, 'typography');

            return (await fileHeader({ file })) + renderCss(presets, 'typography');
        }
    });

    StyleDictionary.registerFormat({
        name: 'kbq-css/md-typography-classes',
        format: async function ({ dictionary, file }) {
            const presets = collectPresets(dictionary.allTokens, 'md-typography');

            return (await fileHeader({ file })) + renderCss(presets, 'md-typography');
        }
    });

    StyleDictionary.registerFormat({
        name: 'kbq-scss/typography-classes',
        format: async function ({ dictionary, file }) {
            const groups = [
                {
                    mixin: 'kbq-typography-classes',
                    presets: collectPresets(dictionary.allTokens, 'typography'),
                    group: 'typography'
                },
                {
                    mixin: 'kbq-md-typography-classes',
                    presets: collectPresets(dictionary.allTokens, 'md-typography'),
                    group: 'md-typography'
                }
            ];

            return (await fileHeader({ file })) + renderScss(groups);
        }
    });
};
