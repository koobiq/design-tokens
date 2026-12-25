import build from '../packages/tokens-builder/build.js';
import { cpSync, copyFileSync, writeFileSync, readFileSync } from 'node:fs';
import { appendExportOnce } from './append-export.mjs';

await build([
    {
        name: 'design-tokens',
        buildPath: [
            `packages/design-tokens/web/properties/**/*.json5`,
            `packages/design-tokens/web/components/**/*.json5`
        ],
        outputPath: 'dist/design-tokens/web/'
    }
]);

const prepareTokens = (pkg) => {
    cpSync(`packages/${pkg}`, `dist/${pkg}`, { recursive: true });

    copyFileSync('./LICENSE', `dist/${pkg}/LICENSE`);
};

const updateVersion = (pkg, version) => {
    const packageContent = JSON.parse(readFileSync(`dist/${pkg}/package.json`, 'utf8'));
    packageContent.version = version;

    writeFileSync(`dist/${pkg}/package.json`, JSON.stringify(packageContent, undefined, 2));
};

const updateTokensPackage = () => {
    const packagePath = 'dist/design-tokens/package.json';
    const packageContent = JSON.parse(readFileSync(packagePath, 'utf8'));
    const exportsConfig = {
        ...packageContent.exports,
        './*': {
            default: './*'
        },
        '.': {
            types: './web/js/index.d.ts',
            require: './web/js/index.js',
            import: './web/js/index.mjs'
        }
    };

    packageContent.types = 'web/js/index.d.ts';
    packageContent.main = 'web/js/index.js';
    packageContent.module = 'web/js/index.mjs';
    packageContent.exports = exportsConfig;

    writeFileSync(packagePath, JSON.stringify(packageContent, undefined, 2));
};

const updateJsEntryPoints = () => {
    appendExportOnce(
        'dist/design-tokens/web/js/index.mjs',
        `export { TypographyPresets } from './typography-presets.mjs';`
    );
    appendExportOnce(
        'dist/design-tokens/web/js/index.js',
        `module.exports.TypographyPresets = require('./typography-presets.js').TypographyPresets;`
    );
    appendExportOnce(
        'dist/design-tokens/web/js/index.d.ts',
        `export { TypographyPresets, type TypographyPreset } from './typography-presets';`
    );
};

const currentVersion = JSON.parse(readFileSync('package.json', 'utf8')).version;

prepareTokens('design-tokens');
prepareTokens('tokens-builder');

updateJsEntryPoints();

// The published package ships the root README (the v4 documentation) plus the docs the README
// links to, so the package carries the whole documentation set. The shipped docs cross-link by
// absolute GitHub URLs, so they resolve both on GitHub and on the npm package page.
for (const doc of ['README.md', 'MIGRATION.md', 'STYLING.md', 'TOKENS-WORKFLOW.md', 'FIGMA-COLOR-COMPARISON.md']) {
    copyFileSync(doc, `dist/design-tokens/${doc}`);
}

updateVersion('tokens-builder', currentVersion);
updateVersion('design-tokens', currentVersion);

updateTokensPackage();
