import { hasValue } from '../filters/has-value.js';

const shipped = (token) => hasValue(token);

export default {
    js: {
        transformGroup: 'kbq/ts',
        // Tokens with a null value are deliberately unstyled; the TypeScript declaration
        // format throws on them, and they would be noise in the other two.
        files: [
            {
                destination: 'js/index.mjs',
                format: 'javascript/es6',
                filter: shipped
            },
            {
                destination: 'js/index.js',
                format: 'javascript/module-flat',
                filter: shipped
            },
            {
                destination: 'js/index.d.ts',
                format: 'typescript/es6-declarations',
                filter: shipped
            },
            {
                destination: 'js/typography-presets.mjs',
                format: 'kbq-js/typography-presets-esm',
                filter: shipped
            },
            {
                destination: 'js/typography-presets.js',
                format: 'kbq-js/typography-presets-cjs',
                filter: shipped
            },
            {
                destination: 'js/typography-presets.d.ts',
                format: 'kbq-js/typography-presets-dts',
                filter: shipped
            }
        ]
    }
};
