// SPDX-License-Identifier: MPL-2.0
function verifyUF2(bytes, family) {
    if (!bytes.length || bytes.length % 512 !== 0) throw new Error('Invalid UF2 length');
    const count = bytes.length / 512;
    const blocks = new Set();
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    for (let offset = 0; offset < bytes.length; offset += 512) {
        const word = index => view.getUint32(offset + index * 4, true);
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
        const bytes = record.slice(1).match(/../g).map(byte => parseInt(byte, 16));
        if (bytes[0] + 5 !== bytes.length || (bytes.reduce((sum, byte) => sum + byte, 0) & 255))
            throw new Error('Invalid Intel HEX checksum or byte count');
        if (bytes[3] === 0 && bytes[0]) data = true;
        if ((bytes[3] === 1) !== (i === records.length - 1)) throw new Error('Invalid Intel HEX end of file');
    }
    if (!data) throw new Error('Intel HEX file contains no data');
}

export function firmwareBytes(contents, board) {
    if (!contents) throw new Error('PXT did not return the requested firmware image');
    if (board.format === 'uf2') {
        const bytes = Uint8Array.from(atob(contents), char => char.charCodeAt(0));
        verifyUF2(bytes, Number(board.family));
        return bytes;
    }
    verifyHex(contents);
    return new TextEncoder().encode(contents);
}
