// SPDX-License-Identifier: MPL-2.0
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {VENDORED_EXTENSIONS} from '../pxt/glue.js';
import {lockedExtension} from '../extensions.mjs';
import {sha256, sdkDirectory} from '../setup.mjs';
import {compileArcadeProject, singleSourceProject, translateArcadeProject} from './build.mjs';

/** Every locked GitHub extension the project reaches through its own dependencies and theirs. */
function reachedExtensions (files) {
    const {dependencies = {}, testDependencies = {}} = JSON.parse(files['pxt.json']);
    const reached = new Map();
    const queue = Object.values({...dependencies, ...testDependencies});
    for (const spec of queue) {
        const entry = lockedExtension(spec);
        const key = entry && `${entry.repo}@${entry.commit}`;
        if (!entry || reached.has(key)) continue;
        reached.set(key, {repo: entry.repo, commit: entry.commit, licence: entry.licence});
        queue.push(...Object.values(entry.dependencies));
    }
    return [...reached].sort(([a], [b]) => a < b ? -1 : 1).map(([, extension]) => extension);
}

function licenceTexts (extensions) {
    const section = (title, text) => `${title}\n${'='.repeat(title.length)}\n\n${text.trim()}\n`;
    const sdk = name => readFileSync(join(sdkDirectory(), `LICENSE-${name}.txt`), 'utf8');
    const vendored = repo => VENDORED_EXTENSIONS.find(item => item.repo.toLowerCase() === repo.toLowerCase())?.licenceText.text;
    return 'This application contains code compiled from the MakeCode Arcade SDK and from the\n' +
        'extensions listed below. Their authors keep their rights in it.\n\n' + [
        section('MakeCode Arcade (microsoft/pxt-arcade)', sdk('pxt-arcade')),
        section('MakeCode core packages (microsoft/pxt-common-packages)', sdk('pxt-core')),
        ...extensions.map(({repo, commit, licence}) => section(`Extension ${repo}`, `Commit ${commit}\nhttps://github.com/${repo}\n` +
            (licence ? `Licence recorded as ${licence}.\n${vendored(repo) ?
                `\n${vendored(repo)}` : 'Its text is in the repository above.'}` :
                'No licence is recorded for this extension. Ask its author before you pass this package on.')))
    ].join('\n');
}

/** Compile a project, or one TypeScript file packaged at `scriptPath`, to C. */
export async function translateForPackage (authored, scriptPath) {
    const files = typeof authored === 'string' ? singleSourceProject('main.ts', authored) : authored;
    const {program, locate} = await compileArcadeProject(files);
    const c = await translateArcadeProject(files, {program, locate: typeof authored === 'string' ?
        info => { const found = locate(info); return found && {...found, file: scriptPath}; } : locate});
    const extensions = reachedExtensions(files);
    const {target: version} = JSON.parse(readFileSync(join(sdkDirectory(), 'target.json'), 'utf8')).versions;
    return {c, extensions, licences: licenceTexts(extensions), program: {sha256: sha256(program)},
        sdk: {name: 'pxt-arcade', version, licence: 'MIT'}};
}
