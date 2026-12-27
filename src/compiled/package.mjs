// SPDX-License-Identifier: MPL-2.0
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {lockedExtension} from '../extensions.mjs';
import {sha256, sdkDirectory} from '../setup.mjs';
import {compileArcadeProject, singleSourceProject, translateArcadeProject} from './build.mjs';

// The PXT resolver already handled aliases, conflicts, test dependencies
// and transitive packages. Walking the manifest again can pick a different version.
function reachedExtensions (specs) {
    const reached = new Map();
    for (const spec of specs) {
        const entry = lockedExtension(spec);
        if (!entry) throw new Error('Missing extension provenance for ' + spec);
        const {repo, commit, licence, licenceText} = entry;
        reached.set(`${repo}@${commit}`, {repo, commit, licence, text: licenceText?.text});
    }
    return [...reached].sort(([a], [b]) => a < b ? -1 : 1).map(([, extension]) => extension);
}

function licenceTexts (extensions) {
    const section = (title, text) => `${title}\n${'='.repeat(title.length)}\n\n${text.trim()}\n`;
    const sdk = name => readFileSync(join(sdkDirectory(), `LICENSE-${name}.txt`), 'utf8');
    return 'This application contains code compiled from the MakeCode Arcade SDK and from the\n' +
        'extensions listed below. Their authors keep their rights in it.\n\n' + [
        section('MakeCode Arcade (microsoft/pxt-arcade)', sdk('pxt-arcade')),
        section('MakeCode core packages (microsoft/pxt-common-packages)', sdk('pxt-core')),
        ...extensions.map(({repo, commit, licence, text}) => section(`Extension ${repo}`, `Commit ${commit}\nhttps://github.com/${repo}\n` +
            (licence ? `Licence recorded as ${licence}.\n${text ?
                `\n${text}` : 'Its text is in the repository above.'}` :
                'No licence is recorded for this extension. Ask its author before you pass this package on.')))
    ].join('\n');
}

/** Compile a project, or one TypeScript file packaged at `scriptPath`, to C. */
export async function translateForPackage (authored, scriptPath) {
    const files = typeof authored === 'string' ? singleSourceProject('main.ts', authored) : authored;
    const {program, locate, extensionSpecs} = await compileArcadeProject(files);
    const c = await translateArcadeProject(files, {program, locate: typeof authored === 'string' ?
        info => { const found = locate(info); return found && {...found, file: scriptPath}; } : locate});
    const extensions = reachedExtensions(extensionSpecs);
    const {target: version} = JSON.parse(readFileSync(join(sdkDirectory(), 'target.json'), 'utf8')).versions;
    return {c, extensions, licences: licenceTexts(extensions), program: {sha256: sha256(program)},
        sdk: {name: 'pxt-arcade', version, licence: 'MIT'}};
}
