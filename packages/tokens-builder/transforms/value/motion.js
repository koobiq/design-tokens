const tokenPath = (token) => token.path?.join('.') ?? token.name ?? '<unknown token>';

export const serializeDuration = (value, path) => {
    if (
        value === null ||
        typeof value !== 'object' ||
        Array.isArray(value) ||
        !Number.isFinite(value.value) ||
        !['ms', 's'].includes(value.unit)
    ) {
        throw new Error(`${path}: expected duration { value: <finite number>, unit: "ms" | "s" }`);
    }

    return `${value.value}${value.unit}`;
};

export const serializeCubicBezier = (value, path) => {
    if (
        !Array.isArray(value) ||
        value.length !== 4 ||
        !value.every(Number.isFinite) ||
        value[0] < 0 ||
        value[0] > 1 ||
        value[2] < 0 ||
        value[2] > 1
    ) {
        throw new Error(
            `${path}: expected cubicBezier [x1, y1, x2, y2] with finite numbers and x coordinates in [0, 1]`
        );
    }

    return `cubic-bezier(${value.join(', ')})`;
};

export default (StyleDictionary) => {
    StyleDictionary.registerTransform({
        name: 'kbq-value/motion',
        type: 'value',
        filter: (token) => ['duration', 'cubicBezier'].includes(token.$type ?? token.type),
        transform: (token, _config, options) => {
            const type = token.$type ?? token.type;
            const value = options?.usesDtcg ? token.$value : token.value;

            return type === 'duration'
                ? serializeDuration(value, tokenPath(token))
                : serializeCubicBezier(value, tokenPath(token));
        }
    });
};
