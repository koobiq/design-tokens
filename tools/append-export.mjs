import { readFileSync, writeFileSync } from 'node:fs';

export const appendExportOnce = (file, statement) => {
    const content = readFileSync(file, 'utf8');

    if (content.includes(statement)) return;

    writeFileSync(file, `${content.trimEnd()}\n\n${statement}\n`);
};
