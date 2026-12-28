// SPDX-License-Identifier: MPL-2.0
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {buildCompiledProgram, compileCompiledRuntime} from './compiled/build.mjs';
import {translateForPackage} from './compiled/package.mjs';
import {readInput} from './project.mjs';
import {sha256} from './setup.mjs';

export {setup, readSDK} from './setup.mjs';
export {compileArcadeProject, singleSourceProject, translateArcadeProject} from './compiled/build.mjs';
export {readInput} from './project.mjs';
export {buildWeb} from './web/build.mjs';

export async function nativeProject (input) {
    const {c, licences, sdk, program} = await translateForPackage(await readInput(input));
    const read = name => readFile(new URL(name, import.meta.url), 'utf8');
    const notices = [await read('NOTICE.txt'), await read('../LICENSE'), await read('../vendor/CrispWright-BSD.txt'), licences];
    return {c, notices: notices.join('\n\n'), sdk, program};
}

export async function buildLinux (input, output) {
    if (process.platform !== 'linux') throw new Error('The Linux exporter requires Linux. Use desktop for a native desktop build.');
    const {c, notices, sdk, program} = await nativeProject(input);
    const temp = await mkdtemp(join(tmpdir(), 'arcade-'));
    try {
        const {elfPath} = await buildCompiledProgram(c, output, compileCompiledRuntime(temp));
        await writeFile(join(output, 'NOTICES.txt'), notices, {flag: 'wx'});
        return {sdk, program, source: sha256(c), executable: sha256(await readFile(elfPath))};
    } finally {
        await rm(temp, {recursive: true, force: true});
    }
}
