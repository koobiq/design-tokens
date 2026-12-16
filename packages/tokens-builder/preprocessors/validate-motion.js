import { serializeDuration, serializeCubicBezier } from '../transforms/value/motion.js';

const MOTION_TYPES = new Set(['duration', 'cubicBezier']);
const ALIAS = /^\{([^{}]+)\}$/;

export const validateMotion = (tokens) => {
    const entries = new Map();
    const collect = (node, path = [], inheritedType) => {
        if (node === null || typeof node !== 'object' || Array.isArray(node)) return;

        const type = node.$type ?? inheritedType;

        if ('$value' in node) {
            entries.set(path.join('.'), { value: node.$value, type });

            return;
        }

        for (const [name, child] of Object.entries(node)) {
            if (!name.startsWith('$')) collect(child, [...path, name], type);
        }
    };

    collect(tokens);

    const resolve = (path, expectedType, seen = new Set()) => {
        const entry = entries.get(path);

        if (!entry) throw new Error(`${path}: motion token reference does not exist`);
        if (seen.has(path)) throw new Error(`${path}: circular motion token reference`);
        if (entry.type && entry.type !== expectedType) {
            throw new Error(`${path}: expected ${expectedType}, received ${entry.type}`);
        }

        const alias = typeof entry.value === 'string' && entry.value.match(ALIAS);

        if (!alias) return entry.value;

        seen.add(path);

        return resolve(alias[1], expectedType, seen);
    };

    for (const [path, entry] of entries) {
        if (!MOTION_TYPES.has(entry.type)) continue;

        const value = resolve(path, entry.type);

        if (entry.type === 'duration') serializeDuration(value, path);
        else serializeCubicBezier(value, path);
    }

    return tokens;
};

export default (StyleDictionary) => {
    StyleDictionary.registerPreprocessor({
        name: 'kbq/validate-motion',
        preprocessor: validateMotion
    });
};
