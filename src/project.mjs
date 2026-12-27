// SPDX-License-Identifier: MPL-2.0
import {readFile, realpath} from 'node:fs/promises';
import {dirname, isAbsolute, join, relative, sep, extname, basename} from 'node:path';
import {singleSourceProject} from './compiled/build.mjs';

function readRecord (text, filename) {
    let record;
    try {
        record = JSON.parse(text);
    } catch (error) {
        throw new Error(`${filename}: ${error.message}`, {cause: error});
    }
    if (!record || typeof record !== 'object' || Array.isArray(record)) {
        throw new Error(`${filename}: Expected a JSON object.`);
    }
    return record;
}

async function projectReader (manifestPath) {
    const root = await realpath(dirname(manifestPath));
    return async path => {
        const resolved = await realpath(path);
        const local = relative(root, resolved);
        if (isAbsolute(local) || local === '..' || local.startsWith('..' + sep)) {
            throw new Error(`${path}: Project file must stay under its manifest directory.`);
        }
        return readFile(resolved, 'utf8');
    };
}

export async function readAuthoredProject (manifestPath) {
    const readSource = await projectReader(manifestPath);
    const files = {__proto__: null, 'pxt.json': await readSource(manifestPath)};
    const {files: names = [], testFiles = []} = readRecord(files['pxt.json'], manifestPath);
    for (const name of [...names, ...testFiles]) {
        files[name] = await readSource(join(dirname(manifestPath), name));
    }
    return files;
}

export async function readInput (input) {
    if (basename(input) === 'pxt.json') return readAuthoredProject(input);
    const ext = extname(input);
    if (!['.ts', '.py'].includes(ext)) throw new Error('Expected an Arcade .ts file, .py file or pxt.json.');
    return singleSourceProject('main' + ext, await readFile(input, 'utf8'));
}
