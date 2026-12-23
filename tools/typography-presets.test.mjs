import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import JSON5 from 'json5';
import StyleDictionary from 'style-dictionary';
import '../packages/tokens-builder/build.js';
import getConfig from '../packages/tokens-builder/configs/index.js';
import { collectPresets } from '../packages/tokens-builder/formats/typography-presets.js';
import { appendExportOnce } from './append-export.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

const format = async (tokens, destination, platform = 'js') => {
    const config = getConfig({ buildPath: [], outputPath: 'test-output/' });
    const selected = config.platforms[platform];
    const file = selected.files.find((entry) => entry.destination === destination);

    assert.ok(file, destination);
    config.tokens = tokens;
    config.log = { verbosity: 'silent', warnings: 'error' };
    config.platforms = {
        [platform]: {
            ...selected,
            actions: [],
            files: [file]
        }
    };

    const [{ output }] = await new StyleDictionary(config).formatPlatform(platform);

    return output;
};

const formatRealSource = async (platform, destination) => {
    const config = getConfig({
        buildPath: [
            `${root}packages/design-tokens/web/properties/**/*.json5`,
            `${root}packages/design-tokens/web/components/**/*.json5`
        ],
        outputPath: 'test-output/'
    });
    const selected = config.platforms[platform];
    const file = selected.files.find((entry) => entry.destination === destination);

    assert.ok(file, destination);
    config.log = { verbosity: 'silent', warnings: 'error' };
    config.platforms = {
        [platform]: {
            ...selected,
            actions: [],
            files: [file]
        }
    };

    const [{ output }] = await new StyleDictionary(config).formatPlatform(platform);

    return output;
};

const preset = (value) => ({ $type: 'typography', $value: value });

const tokens = {
    typography: {
        beta: preset({
            fontSize: '14px',
            lineHeight: '14px',
            fontWeight: 400,
            fontFamily: 'Inter',
            fontStyle: 'italic'
        }),
        alpha: preset({
            fontSize: '12px',
            lineHeight: '12px',
            fontWeight: 400,
            fontFamily: 'Inter',
            textOverflow: 'ellipsis'
        }),
        'zh-CN': {
            $type: 'fontWeight',
            fontWeight: { $value: 'normal' },
            'text-normal-strong': { 'font-weight': { $value: 'normal' } }
        },
        'fa-IR': {
            $type: 'fontFamily',
            fontFamily: { $value: 'Inter' },
            title: { 'font-family': { $value: 'Inter' } }
        }
    },
    'md-typography': {
        $type: 'typography',
        'md-h1': { $value: '{typography.beta}' },
        'md-h2': { $value: '{typography.alpha}' }
    }
};

const expectedPresets = {
    alpha: {
        fontFamily: 'Inter',
        fontSize: '12px',
        fontWeight: 400,
        lineHeight: '12px',
        textOverflow: 'ellipsis'
    },
    beta: {
        fontFamily: 'Inter',
        fontSize: '14px',
        fontStyle: 'italic',
        fontWeight: 400,
        lineHeight: '14px'
    }
};

const header = '/**\n * Do not edit directly\n */\n\n';

const presetKeys = (source) =>
    Object.keys(source)
        .filter(
            (key) => !key.startsWith('$') && source[key] && typeof source[key] === 'object' && '$value' in source[key]
        )
        .sort();

const cssRule = (selector, declarations) => `${selector} {\n${declarations.map((line) => `  ${line}`).join('\n')}\n}`;

const scssRule = (name, declarations) =>
    `  .#{$prefix}${name} {\n${declarations.map((line) => `    ${line}`).join('\n')}\n  }`;

const alphaDeclarations = [
    'font-size: var(--kbq-typography-alpha-font-size);',
    'font-weight: var(--kbq-typography-alpha-font-weight);',
    'line-height: var(--kbq-typography-alpha-line-height);',
    'font-family: var(--kbq-typography-alpha-font-family);',
    'text-overflow: var(--kbq-typography-alpha-text-overflow);'
];

const betaDeclarations = [
    'font-size: var(--kbq-typography-beta-font-size);',
    'font-style: var(--kbq-typography-beta-font-style);',
    'font-weight: var(--kbq-typography-beta-font-weight);',
    'line-height: var(--kbq-typography-beta-line-height);',
    'font-family: var(--kbq-typography-beta-font-family);'
];

const mdDeclarations = (name, source) =>
    source.map((line) =>
        line.replace('--kbq-typography-', `--kbq-md-typography-${name}-`).replace(/-(alpha|beta)-/, '-')
    );

test('typography presets are sorted objects keyed by preset and exclude md-typography and locale overrides', async () => {
    const esm = await format(tokens, 'js/typography-presets.mjs');

    assert.match(esm, /^\/\*\*\n \* Do not edit directly\n \*\/\n\n/);
    assert.match(esm, /export const TypographyPresets = \{/);
    assert.doesNotMatch(esm, /md-h1|md-h2|md-typography|zh-CN|fa-IR/);

    const match = esm.match(/export const TypographyPresets = (\{[\s\S]*\});\n$/);

    assert.ok(match, 'TypographyPresets export');
    assert.deepEqual(JSON.parse(match[1]), expectedPresets);
    assert.deepEqual(Object.keys(JSON.parse(match[1])), ['alpha', 'beta']);
    assert.deepEqual(Object.keys(JSON.parse(match[1]).alpha), [
        'fontFamily',
        'fontSize',
        'fontWeight',
        'lineHeight',
        'textOverflow'
    ]);
});

test('typography preset outputs match esm, cjs and dts shapes', async () => {
    const esm = await format(tokens, 'js/typography-presets.mjs');
    const cjs = await format(tokens, 'js/typography-presets.js');
    const dts = await format(tokens, 'js/typography-presets.d.ts');
    const body = JSON.stringify(expectedPresets, null, 2);

    assert.equal(esm, `/**\n * Do not edit directly\n */\n\nexport const TypographyPresets = ${body};\n`);
    assert.equal(cjs, `/**\n * Do not edit directly\n */\n\nmodule.exports = { TypographyPresets: ${body} };\n`);
    assert.equal(
        dts,
        '/**\n * Do not edit directly\n */\n\n' +
            'export declare const TypographyPresets: {\n' +
            '  readonly "alpha": {\n' +
            '    readonly "fontFamily": "Inter";\n' +
            '    readonly "fontSize": "12px";\n' +
            '    readonly "fontWeight": 400;\n' +
            '    readonly "lineHeight": "12px";\n' +
            '    readonly "textOverflow": "ellipsis";\n' +
            '  };\n' +
            '  readonly "beta": {\n' +
            '    readonly "fontFamily": "Inter";\n' +
            '    readonly "fontSize": "14px";\n' +
            '    readonly "fontStyle": "italic";\n' +
            '    readonly "fontWeight": 400;\n' +
            '    readonly "lineHeight": "14px";\n' +
            '  };\n' +
            '};\n' +
            'export type TypographyPreset = keyof typeof TypographyPresets;\n'
    );
});

test('typography preset object matches typography.json5 preset keys and values', async () => {
    const source = JSON5.parse(
        readFileSync(`${root}packages/design-tokens/web/properties/typography.json5`, 'utf8')
    ).typography;
    const expected = presetKeys(source);
    const output = await formatRealSource('js', 'js/typography-presets.mjs');
    const match = output.match(/export const TypographyPresets = (\{[\s\S]*\});\n$/);

    assert.ok(match, 'TypographyPresets export');

    const presets = JSON.parse(match[1]);

    assert.deepEqual(Object.keys(presets), expected);
    assert.equal(presets.headline.fontSize, '28px');
    assert.equal(presets.headline.lineHeight, '32px');
    assert.equal(presets.headline.fontWeight, 700);
    assert.equal(
        presets.headline.fontFamily,
        "'TT-Positive', Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif"
    );
    assert.equal(presets['caps-big'].textTransform, 'uppercase');
    assert.equal(presets['italic-big'].fontStyle, 'italic');
    assert.ok(!('fontStyle' in presets.headline));

    for (const properties of Object.values(presets)) {
        assert.deepEqual(Object.keys(properties), [...Object.keys(properties)].sort());
    }
});

test('typography class CSS derives declarations per preset in canonical order with extras last', async () => {
    const css = await format(tokens, 'css/typography-classes.css', 'css');

    assert.equal(
        css,
        header + cssRule('.kbq-alpha', alphaDeclarations) + '\n\n' + cssRule('.kbq-beta', betaDeclarations) + '\n'
    );
    assert.doesNotMatch(css, /md-h1|md-h2|md-typography|zh-CN|fa-IR|font-style: var\(--kbq-typography-alpha/);
});

test('md typography class CSS derives declarations per preset in canonical order with extras last', async () => {
    const css = await format(tokens, 'css/md-typography-classes.css', 'css');
    const mdH1 = mdDeclarations('md-h1', betaDeclarations);
    const mdH2 = mdDeclarations('md-h2', alphaDeclarations);

    assert.equal(css, header + cssRule('.kbq-md-h1', mdH1) + '\n\n' + cssRule('.kbq-md-h2', mdH2) + '\n');
    assert.doesNotMatch(css, /zh-CN|fa-IR/);
});

test('typography class SCSS wraps both groups in prefixable mixins with per-preset declarations', async () => {
    const scss = await format(tokens, '_typography-classes.scss', 'scss');

    assert.equal(
        scss,
        header +
            "@mixin kbq-typography-classes($prefix: 'kbq-') {\n" +
            scssRule('alpha', alphaDeclarations) +
            '\n\n' +
            scssRule('beta', betaDeclarations) +
            '\n}\n\n' +
            "@mixin kbq-md-typography-classes($prefix: 'kbq-') {\n" +
            scssRule('md-h1', mdDeclarations('md-h1', betaDeclarations)) +
            '\n\n' +
            scssRule('md-h2', mdDeclarations('md-h2', alphaDeclarations)) +
            '\n}\n'
    );
    assert.match(scss, /\.#\{\$prefix\}alpha \{/);
    assert.match(scss, /\.#\{\$prefix\}md-h1 \{/);
});

test('null-valued tokens are skipped and presets with no valued properties are omitted', async () => {
    const nullTokens = {
        typography: {
            kept: { $type: 'typography', $value: { fontSize: '12px', fontWeight: null } },
            empty: { $type: 'typography', $value: { fontWeight: null, fontFamily: null } }
        }
    };

    const esm = await format(nullTokens, 'js/typography-presets.mjs');

    assert.ok(esm.includes('"kept": {\n    "fontSize": "12px"\n  }'));
    assert.doesNotMatch(esm, /empty|fontWeight|fontFamily/);

    const css = await format(nullTokens, 'css/typography-classes.css', 'css');

    assert.match(css, /\.kbq-kept \{/);
    assert.doesNotMatch(css, /\.kbq-empty|font-weight|font-family/);

    const scss = await format(nullTokens, '_typography-classes.scss', 'scss');

    assert.doesNotMatch(scss, /empty|font-weight|font-family/);

    assert.deepEqual(
        collectPresets(
            [
                { path: ['typography', 'kept', 'fontSize'], $value: '12px' },
                { path: ['typography', 'kept', 'fontWeight'], $value: null },
                { path: ['typography', 'empty', 'fontWeight'], $value: null }
            ],
            'typography'
        ),
        { kept: { fontSize: '12px' } }
    );
});

test('direct locale tokens are excluded from presets and classes', async () => {
    const localeTokens = {
        typography: {
            'zh-CN': { $type: 'fontWeight', fontWeight: { $value: 'normal' } },
            'fa-IR': { $type: 'fontFamily', fontFamily: { $value: 'Inter' } },
            valid: { $type: 'typography', $value: { fontSize: '12px' } }
        }
    };

    const esm = await format(localeTokens, 'js/typography-presets.mjs');
    const match = esm.match(/export const TypographyPresets = (\{[\s\S]*\});\n$/);

    assert.ok(match, 'TypographyPresets export');
    assert.deepEqual(Object.keys(JSON.parse(match[1])), ['valid']);

    const css = await format(localeTokens, 'css/typography-classes.css', 'css');

    assert.match(css, /\.kbq-valid \{/);
    assert.doesNotMatch(css, /zh-cn|fa-ir/);
});

test('unsafe preset names throw a clear error with the token path', async () => {
    assert.throws(
        () => collectPresets([{ path: ['typography', 'Bad_Name', 'fontSize'], $value: '12px' }], 'typography'),
        /Unsafe typography preset name "Bad_Name" at typography\.Bad_Name\.fontSize/
    );

    await assert.rejects(
        () =>
            format(
                { typography: { Bad_Name: { $type: 'typography', $value: { fontSize: '12px' } } } },
                'css/typography-classes.css',
                'css'
            ),
        /Unsafe typography preset name "Bad_Name" at typography\.Bad_Name\.fontSize/
    );
});

test('generated typography class outputs match source preset keys and stay out of index.css', async () => {
    const typographySource = JSON5.parse(
        readFileSync(`${root}packages/design-tokens/web/properties/typography.json5`, 'utf8')
    ).typography;
    const mdTypographySource = JSON5.parse(
        readFileSync(`${root}packages/design-tokens/web/properties/md-typography.json5`, 'utf8')
    )['md-typography'];
    const expectedTypography = presetKeys(typographySource);
    const expectedMd = presetKeys(mdTypographySource);

    const css = await formatRealSource('css', 'css/typography-classes.css');
    const mdCss = await formatRealSource('css', 'css/md-typography-classes.css');
    const scss = await formatRealSource('scss', '_typography-classes.scss');
    const selectors = (output) => [...output.matchAll(/^\.kbq-([a-z0-9-]+) \{$/gm)].map((match) => match[1]);

    assert.deepEqual(selectors(css), expectedTypography);
    assert.deepEqual(selectors(mdCss), expectedMd);
    assert.doesNotMatch(css, /zh-cn|fa-ir|md-h1/);
    assert.doesNotMatch(mdCss, /zh-cn|fa-ir/);

    assert.match(scss, /@mixin kbq-typography-classes\(\$prefix: 'kbq-'\) \{/);
    assert.match(scss, /@mixin kbq-md-typography-classes\(\$prefix: 'kbq-'\) \{/);
    assert.match(scss, /\.#\{\$prefix\}headline \{/);
    assert.match(scss, /\.#\{\$prefix\}md-h1 \{/);

    const { index } = getConfig({ buildPath: [], outputPath: 'test-output/' }).platforms.css;

    assert.ok(!index.files.some((file) => file.includes('typography-classes')));
});

test('every var() used by generated typography classes is defined in typography CSS variables', async () => {
    const typographyCss = await formatRealSource('css', 'css/typography.css');
    const mdTypographyCss = await formatRealSource('css', 'css/md-typography.css');
    const classesCss = await formatRealSource('css', 'css/typography-classes.css');
    const mdClassesCss = await formatRealSource('css', 'css/md-typography-classes.css');
    const scss = await formatRealSource('scss', '_typography-classes.scss');

    const defined = new Set(
        [...`${typographyCss}\n${mdTypographyCss}`.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((match) => match[1])
    );
    const used = [...`${classesCss}\n${mdClassesCss}\n${scss}`.matchAll(/var\((--[a-z0-9-]+)\)/g)].map(
        (match) => match[1]
    );

    assert.ok(used.length > 0);

    for (const variable of used) {
        assert.ok(defined.has(variable), `missing CSS variable ${variable}`);
    }
});

test('root entry point export append is idempotent', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dt-entry-points-'));
    const file = join(dir, 'index.mjs');

    try {
        writeFileSync(file, 'export const A = 1;\n');

        const statement = "export { TypographyPresets } from './typography-presets.mjs';";

        appendExportOnce(file, statement);
        appendExportOnce(file, statement);

        assert.equal(readFileSync(file, 'utf8'), `export const A = 1;\n\n${statement}\n`);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }

    const buildScript = readFileSync(`${root}tools/build.mjs`, 'utf8');

    assert.match(buildScript, /export \{ TypographyPresets \} from '\.\/typography-presets\.mjs';/);
    assert.match(
        buildScript,
        /module\.exports\.TypographyPresets = require\('\.\/typography-presets\.js'\)\.TypographyPresets;/
    );
    assert.match(buildScript, /export \{ TypographyPresets, type TypographyPreset \} from '\.\/typography-presets';/);
});
