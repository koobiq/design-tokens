import { test } from 'node:test';
import assert from 'node:assert/strict';
import { motionRows } from './generate-styling-md.mjs';

test('motion reference renders typed durations and curves and omits private groups', () => {
    const rows = motionRows({
        duration: {
            $type: 'duration',
            s: { $value: { value: 100, unit: 'ms' }, $description: 'Quick feedback.' }
        },
        easing: {
            $type: 'cubicBezier',
            enter: { $value: [0, 0, 0.38, 0.9] }
        },
        internal: { private: true, $type: 'duration', hidden: { $value: { value: 10, unit: 'ms' } } }
    });

    assert.equal(
        rows,
        [
            '| `--kbq-duration-s` | `100ms` | Quick feedback. |',
            '| `--kbq-easing-enter` | `cubic-bezier(0, 0, 0.38, 0.9)` |  |'
        ].join('\n')
    );
});
