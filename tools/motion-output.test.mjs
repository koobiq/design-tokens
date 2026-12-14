import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSON5 from 'json5';
import StyleDictionary from 'style-dictionary';
import build from '../packages/tokens-builder/build.js';
import getConfig from '../packages/tokens-builder/configs/index.js';
import { serializeDuration, serializeCubicBezier } from '../packages/tokens-builder/transforms/value/motion.js';

const source = fileURLToPath(new URL('../packages/design-tokens/web/', import.meta.url));
const motion = () => JSON5.parse(fs.readFileSync(path.join(source, 'properties/motion.json5'), 'utf8'));
const expected = [
    ['duration-xs', 'DurationXs', '50ms'],
    ['duration-s', 'DurationS', '100ms'],
    ['duration-l', 'DurationL', '150ms'],
    ['duration-xl', 'DurationXl', '200ms'],
    ['duration-xxl', 'DurationXxl', '300ms'],
    ['easing-normal', 'EasingNormal', 'cubic-bezier(0.2, 0, 0.38, 0.9)'],
    ['easing-enter', 'EasingEnter', 'cubic-bezier(0, 0, 0.38, 0.9)'],
    ['easing-exit', 'EasingExit', 'cubic-bezier(0.2, 0, 1, 0.9)'],
    ['delay-overlay-exit', 'DelayOverlayExit', '100ms']
];

const format = async (tokens, platform, destination) => {
    const config = getConfig({ buildPath: [], outputPath: 'test-output/' });
    const selected = config.platforms[platform];
    const file = selected.files.find((entry) => entry.destination === destination);

    assert.ok(file, destination);
    config.tokens = tokens;
    config.log = { verbosity: 'silent', warnings: 'error' };
    config.platforms = { [platform]: { ...selected, actions: [], files: [file] } };

    const dictionary = new StyleDictionary(config, { init: false });

    await dictionary.init();
    const [{ output }] = await dictionary.formatPlatform(platform);

    return output;
};

test('serializes duration units and fractional values without converting them', () => {
    for (const [value, unit] of [
        [50, 'ms'],
        [0.5, 'ms'],
        [1.25, 's'],
        [0, 's'],
        [-25, 'ms']
    ]) {
        assert.equal(serializeDuration({ value, unit }, 'delay.test'), `${value}${unit}`);
    }
});

test('cubicBezier allows overshooting y coordinates and boundary x coordinates', () => {
    assert.equal(serializeCubicBezier([0, -0.5, 1, 1.8], 'easing.test'), 'cubic-bezier(0, -0.5, 1, 1.8)');
});

test('all nine motion tokens ship as CSS, Sass and matching JS/TS exports', async () => {
    const css = await format(motion(), 'css', 'css/motion.css');
    const scss = await format(motion(), 'scss', '_variables.scss');
    const esm = await format(motion(), 'js', 'js/index.mjs');
    const cjs = await format(motion(), 'js', 'js/index.js');
    const types = await format(motion(), 'js', 'js/index.d.ts');

    assert.match(css, /:root \{/);
    assert.equal([...css.matchAll(/--kbq-[\w-]+:/g)].length, 9);
    assert.doesNotMatch(css, /\.kbq-light|\.kbq-dark|--kbq-motion-/);
    for (const [name, jsName, value] of expected) {
        assert.ok(css.includes(`--kbq-${name}: ${value};`), name);
        assert.ok(scss.includes(`$${name}: ${value};`), name);
        assert.ok(esm.includes(`export const ${jsName} = "${value}";`), jsName);
        assert.ok(cjs.includes(`${jsName}: "${value}"`), jsName);
        assert.ok(types.includes(`export const ${jsName}: string;`), jsName);
    }
    for (const output of [css, scss, esm, cjs, types]) assert.doesNotMatch(output, /\[object Object\]/);
});

test('motion aliases resolve in every platform and keep CSS references', async () => {
    const tokens = motion();
    tokens.duration.alias = { $value: '{duration.s}' };
    tokens.duration.chain = { $value: '{duration.alias}' };
    tokens.easing.alias = { $value: '{easing.enter}' };
    tokens.easing.chain = { $value: '{easing.alias}' };
    const css = await format(tokens, 'css', 'css/motion.css');

    assert.ok(css.includes('--kbq-duration-alias: var(--kbq-duration-s);'));
    assert.ok(css.includes('--kbq-duration-chain: var(--kbq-duration-alias);'));
    assert.ok(css.includes('--kbq-easing-alias: var(--kbq-easing-enter);'));
    assert.ok(css.includes('--kbq-easing-chain: var(--kbq-easing-alias);'));
    for (const [platform, destination] of [
        ['scss', '_variables.scss'],
        ['js', 'js/index.mjs'],
        ['js', 'js/index.js']
    ]) {
        const output = await format(tokens, platform, destination);

        assert.ok(output.includes('100ms'));
        assert.ok(output.includes('cubic-bezier(0, 0, 0.38, 0.9)'));
        assert.doesNotMatch(output, /\{duration\.|\{easing\.|\[object Object\]/);
    }
});

test('overlay exit delay remains independent when the quick duration changes', async () => {
    const tokens = motion();

    assert.deepEqual(tokens.delay.overlay.exit.$value, { value: 100, unit: 'ms' });
    tokens.duration.s.$value.value = 250;
    const css = await format(tokens, 'css', 'css/motion.css');

    assert.ok(css.includes('--kbq-duration-s: 250ms;'));
    assert.ok(css.includes('--kbq-delay-overlay-exit: 100ms;'));
});

test('invalid typed motion values fail the real build with their token path', async () => {
    const invalidDurations = [
        '100ms',
        100,
        null,
        [],
        {},
        { value: '100', unit: 'ms' },
        { value: 100, unit: 'px' },
        { value: Infinity, unit: 's' }
    ];
    const invalidCurves = [
        'ease',
        null,
        [],
        [0, 0, 1],
        [0, 0, 1, 1, 1],
        ['0', 0, 1, 1],
        [0, NaN, 1, 1],
        [-0.1, 0, 1, 1],
        [0, 0, 1.1, 1]
    ];

    for (const [type, values] of [
        ['duration', invalidDurations],
        ['cubicBezier', invalidCurves]
    ]) {
        for (const value of values) {
            await assert.rejects(
                format({ duration: { broken: { $type: type, $value: value } } }, 'css', 'css/motion.css'),
                /duration\.broken: expected (duration|cubicBezier)/
            );
        }
    }
});

test('missing references and references to incompatible motion values fail', async () => {
    for (const reference of ['{duration.missing}', '{easing.enter}']) {
        const tokens = motion();
        tokens.duration.broken = { $value: reference };

        await assert.rejects(format(tokens, 'css', 'css/motion.css'));
    }
});

test('the packaged CSS indexes and global aggregate include motion once, outside themes', async (t) => {
    const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'koobiq-motion-'));

    t.after(() => fs.rmSync(temporary, { recursive: true, force: true }));
    const config = getConfig({
        buildPath: [path.join(source, 'properties/**/*.json5'), path.join(source, 'components/**/*.json5')],
        outputPath: temporary + '/'
    });

    assert.ok(config.platforms.css.index.files.includes('css/motion.css'));
    config.log = { verbosity: 'silent', warnings: 'error' };
    config.platforms = { css: config.platforms.css };
    await new StyleDictionary(config).buildPlatform('css');
    assert.ok(fs.readFileSync(path.join(temporary, 'css/index.css'), 'utf8').includes("@import './motion.css';"));
    for (const file of ['css/motion.css', 'css/index.bundled.css', 'css-tokens.css']) {
        const output = fs.readFileSync(path.join(temporary, file), 'utf8');

        for (const [name, , value] of expected) {
            assert.equal(output.split(`--kbq-${name}: ${value};`).length - 1, 1, `${file}: ${name}`);
        }
    }
    for (const file of ['css-tokens-light.css', 'css-tokens-dark.css']) {
        assert.doesNotMatch(fs.readFileSync(path.join(temporary, file), 'utf8'), /--kbq-(duration|easing|delay)-/);
    }
});

for (const scenario of ['no motion source', 'private motion groups']) {
    test(`the CSS index builds with ${scenario}`, async (t) => {
        const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'koobiq-empty-motion-'));

        t.after(() => fs.rmSync(temporary, { recursive: true, force: true }));
        const sources = ['properties', 'components'].flatMap((directory) =>
            fs
                .readdirSync(path.join(source, directory), { recursive: true })
                .filter((file) => file.endsWith('.json5') && file !== 'motion.json5')
                .map((file) => path.join(source, directory, file))
        );

        if (scenario === 'private motion groups') {
            const tokens = motion();
            const input = path.join(temporary, 'motion.json');

            for (const group of Object.values(tokens)) group.$extensions = { 'io.koobiq': { private: true } };
            fs.writeFileSync(input, JSON.stringify(tokens));
            sources.push(input);
        }

        const config = getConfig({ buildPath: sources, outputPath: path.join(temporary, 'output/') });

        config.log = { verbosity: 'silent', warnings: 'error' };
        config.platforms = { css: config.platforms.css };
        const dictionary = new StyleDictionary(config, { init: false });

        await dictionary.init();
        await dictionary.buildPlatform('css');
        const output = (file) => fs.readFileSync(path.join(temporary, 'output/css', file), 'utf8');

        assert.doesNotMatch(output('motion.css'), /--kbq-/);
        assert.ok(output('index.css').includes("@import './motion.css';"));
        const bundled = output('index.bundled.css');

        assert.doesNotMatch(bundled, /--kbq-(duration|easing|delay)-/);
        assert.match(bundled, /--kbq-size-m:/);
        assert.match(bundled, /--kbq-plt-slate-1:/);
    });
}

test('the published builder rejects invalid motion source files', async (t) => {
    const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'koobiq-invalid-motion-'));
    const input = path.join(temporary, 'motion.json');

    t.after(() => fs.rmSync(temporary, { recursive: true, force: true }));
    fs.writeFileSync(
        input,
        JSON.stringify({ duration: { broken: { $type: 'duration', $value: { value: 100, unit: 'px' } } } })
    );
    await assert.rejects(
        build([{ name: 'invalid-motion', buildPath: [input], outputPath: path.join(temporary, 'output/') }]),
        /duration\.broken: expected duration/
    );
});
