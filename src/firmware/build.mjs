// SPDX-License-Identifier: MPL-2.0
import {readFile, writeFile} from 'node:fs/promises';
import {extname} from 'node:path';
import {compile} from '../pxt/compile.mjs';
import {readInput} from '../project.mjs';
import {sha256} from '../setup.mjs';
import boards from './boards.json' with {type: 'json'};

import {firmwareBytes} from './validate.mjs';

export async function buildFirmware(input, output, variant, baseFile) {
    if (!Object.hasOwn(boards, variant)) throw new Error('Choose a board profile: ' + Object.keys(boards).join(', '));
    const board = boards[variant];
    if (extname(output) !== '.' + board.format) throw new Error('Choose a new .' + board.format + ' output file');
    const base = await readFile(baseFile);
    if (sha256(base) !== board.sha256) throw new Error('Firmware base does not match ' + variant + ': expected ' + board.base + '.hex');
    let linked = false;
    const result = await compile(await readInput(input), {
        variant,
        getBaseHex: async key => {
            if (key !== board.base) throw new Error('No verified firmware base for the resolved package set: ' + key);
            linked = true;
            return base.toString('utf8');
        }
    });
    if (!result.success) {
        const first = result.diagnostics?.[0];
        throw new Error(first ? first.file + ':' + (first.line + 1) + ' ' + first.message : 'PXT firmware compilation failed');
    }
    const contents = result.outfiles['binary.' + board.format];
    if (!linked) throw new Error('PXT did not use the verified firmware base');
    const bytes = firmwareBytes(contents, board);
    await writeFile(output, bytes, {flag: 'wx'});
    return {variant, format: board.format, baseSha256: board.sha256, sha256: sha256(bytes), bytes: bytes.length};
}
