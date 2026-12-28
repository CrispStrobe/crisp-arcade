// SPDX-License-Identifier: MPL-2.0
async function getJSON(path) {
    const response = await fetch(path);
    if (!response.ok) throw new Error('Could not load ' + path);
    return response.json();
}

self.onmessage = async ({data}) => {
    try {
        self.pxtTargetBundle = await getJSON('target.json');
        importScripts('pxtworker.js', 'compiler.js');
        const project = await getJSON('project.json');
        const boards = await getJSON('boards.json');
        const board = boards[data.variant];
        if (!Object.hasOwn(boards, data.variant)) throw new Error('Unknown board');
        // PXT requests the base for its exact hardware and dependency set.
        // Confirm both that selection and the bytes before linking.
        const getBaseHex = async key => {
            if (key !== board.pxtKey) throw new Error('No verified firmware base for PXT build ' + key);
            const bytes = new TextEncoder().encode(data.hex);
            const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
            const sha256 = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
            if (sha256 !== board.sha256) throw new Error('Firmware base does not match the selected board');
            return data.hex;
        };
        const result = await bwMakeCode.compile(project, {native: true, hwVariant: data.variant, getBaseHex});
        if (!result.success) {
            const error = result.diagnostics[0];
            throw new Error(error ? error.file + ':' + (error.line + 1) + ' ' + error.message : 'PXT compilation failed');
        }
        const bytes = Uint8Array.from(atob(result.outfiles['binary.uf2']), char => char.charCodeAt(0));
        if (!bytes.length || bytes.length % 512 !== 0) throw new Error('Invalid UF2 size');
        const view = new DataView(bytes.buffer);
        for (let offset = 0; offset < bytes.length; offset += 512) {
            const word = index => view.getUint32(offset + index * 4, true);
            if (word(0) !== 0x0a324655 || word(1) !== 0x9e5d5157 || word(127) !== 0x0ab16f30 ||
                !(word(2) & 0x2000) || word(7) !== board.family) throw new Error('Unexpected UF2 block or board family');
        }
        self.postMessage({bytes}, [bytes.buffer]);
    } catch (error) {
        self.postMessage({error: error.message});
    }
};
