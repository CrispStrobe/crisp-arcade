// SPDX-License-Identifier: MPL-2.0
import {readFile, writeFile} from 'node:fs/promises';
import {extname} from 'node:path';
import {compile} from '../pxt/compile.mjs';
import {readInput} from '../project.mjs';
import {sha256} from '../setup.mjs';
import boards from './boards.json' with {type: 'json'};

function verifyUF2(bytes, family) {
    if (!bytes.length || bytes.length % 512 !== 0) throw new Error('Invalid UF2 length');
    const count = bytes.length / 512;
    const blocks = new Set();
    for (let offset = 0; offset < bytes.length; offset += 512) {
        const word = index => bytes.readUInt32LE(offset + index * 4);
        const block = word(5);
        if (word(0) !== 0x0a324655 || word(1) !== 0x9e5d5157 || word(127) !== 0x0ab16f30 ||
            !(word(2) & 0x2000) || word(7) !== family || word(6) !== count ||
            block >= count || blocks.has(block) || !word(4) || word(4) > 476) {
            throw new Error('Invalid UF2 block or firmware family');
        }
        blocks.add(block);
    }
}

function verifyHex(text) {
    const records = text.trim().split(/\r?\n/);
    let data = false;
    for (const [i, record] of records.entries()) {
        if (!/^:(?:[\da-f]{2}){5,260}$/i.test(record)) throw new Error('Invalid Intel HEX record');
        const bytes = Buffer.from(record.slice(1), 'hex');
        if (bytes[0] + 5 !== bytes.length || (bytes.reduce((sum, byte) => sum + byte, 0) & 255))
            throw new Error('Invalid Intel HEX checksum or byte count');
        if (bytes[3] === 0 && bytes[0]) data = true;
        if ((bytes[3] === 1) !== (i === records.length - 1)) throw new Error('Invalid Intel HEX end of file');
    }
    if (!data) throw new Error('Intel HEX file contains no data');
}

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
    if (!linked || !contents) throw new Error('PXT did not return the requested firmware image');
    const bytes = Buffer.from(contents, board.format === 'uf2' ? 'base64' : 'utf8');
    if (board.format === 'uf2') verifyUF2(bytes, Number(board.family));
    else verifyHex(contents);
    await writeFile(output, bytes, {flag: 'wx'});
    return {variant, format: board.format, baseSha256: board.sha256, sha256: sha256(bytes), bytes: bytes.length};
}
