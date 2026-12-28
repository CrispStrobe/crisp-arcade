// SPDX-License-Identifier: MPL-2.0
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {appendFile, mkdtemp, readFile, realpath, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname, isAbsolute, join, relative, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {compileArcadeProject, translateArcadeProject, readSDK} from '../src/index.mjs';
import {buildCompiledProgram, compileCompiledRuntime, programOptimization} from '../src/compiled/build.mjs';
import {sha256} from '../src/setup.mjs';

const commands = ['right', 'a', 'left', 'b', 'wait=200'];
const [mode, input, output, first = '0', count = 'Infinity'] = process.argv.slice(2);
const workspace = await mkdtemp(join(tmpdir(), 'arcade-corpus-'));
const diagnostic = error => String(error.message).slice(0, 1000);

async function check (runtime) {
    const directory = join(workspace, 'build');
    try {
        const files = JSON.parse(await readFile(input, 'utf8'));
        let compiled;
        try {
            compiled = await compileArcadeProject(files);
        } catch (error) {
            return {stage: error.code === 'NO_EXTENSION' ? 'missing-extension' : 'pxt', diagnostic: diagnostic(error)};
        }
        let c;
        try {
            c = await translateArcadeProject(files, compiled);
        } catch (error) {
            return {stage: 'translation', diagnostic: diagnostic(error)};
        }
        let build;
        try {
            build = await buildCompiledProgram(c, directory, runtime);
        } catch (error) {
            return {stage: 'link', diagnostic: diagnostic(error)};
        }
        const result = spawnSync(build.elfPath, ['--probe', directory, ...commands], {
            env: {...process.env, SDL_VIDEODRIVER: 'dummy', SDL_AUDIODRIVER: 'dummy'},
            timeout: 5000, encoding: 'utf8'
        });
        if (result.status !== 0) {
            return {stage: 'startup', diagnostic: result.error?.message || result.stderr.trim().slice(0, 1000) || result.signal};
        }
        const frames = result.stdout.trim().split('\n').map(line => JSON.parse(line));
        assert.equal(frames.length, commands.length + 1);
        assert.deepEqual(frames.map(frame => frame.frame), commands.map((_, i) => i).concat(commands.length));
        return {stage: 'smoke-passed', program: sha256(compiled.program), frames: await Promise.all(frames.map(async ({frame}) =>
            sha256(await readFile(join(directory, 'frame-' + frame + '.rgb')))))};
    } catch (error) {
        return {stage: 'audit-error', diagnostic: diagnostic(error)};
    }
}

try {
    readSDK();
    if (mode === '--child') {
        const runtime = JSON.parse(await readFile(output, 'utf8'));
        console.log(JSON.stringify(await check(runtime)));
    } else {
        assert.equal(mode, 'audit', 'Usage: node scripts/audit-corpus.mjs audit manifest.jsonl new-report.jsonl [first] [count]');
        assert.match(first, /^\d+$/);
        assert.match(count, /^(?:[1-9]\d*|Infinity)$/);
        const manifest = await readFile(input);
        const rows = manifest.toString('utf8').trimEnd().split('\n').map(line => JSON.parse(line));
        const root = await realpath(dirname(resolve(input)));
        const indexed = rows.slice(Number(first), Number(first) + Number(count));
        assert.ok(indexed.length, 'Empty corpus slice');
        const runtimePath = join(workspace, 'runtime.json');
        await writeFile(runtimePath, JSON.stringify(compileCompiledRuntime(workspace)));
        const repo = new URL('..', import.meta.url);
        assert.equal(new Set(indexed.map(row => row.id)).size, indexed.length);
        const git = spawnSync('git', ['rev-parse', 'HEAD'], {cwd: repo, encoding: 'utf8'});
        assert.equal(git.status, 0, 'Run the audit from a Crisp Arcade Git checkout');
        const revision = git.stdout.trim();
        await writeFile(output, JSON.stringify({manifestSha256: sha256(manifest), revision, optimization: programOptimization(),
            commands, first: Number(first), count: indexed.length}) + '\n', {flag: 'wx'});
        for (const [i, row] of indexed.entries()) {
            const path = await realpath(resolve(root, row.filesPath));
            const local = relative(root, path);
            assert.ok(local && !isAbsolute(local) && !local.startsWith('..' + sep) && local !== '..');
            const files = JSON.parse(await readFile(path, 'utf8'));
            assert.ok(files && !Array.isArray(files) && Object.values(files).every(text => typeof text === 'string'));
            const sorted = Object.fromEntries(Object.keys(files).sort().map(key => [key, files[key]]));
            assert.equal(sha256(JSON.stringify(sorted)), row.filesSha256, row.id);
            const result = spawnSync(process.execPath, ['--max-old-space-size=700', fileURLToPath(import.meta.url), '--child', path, runtimePath],
                {timeout: 75000, encoding: 'utf8', env: {...process.env, TMPDIR: workspace}});
            let verdict;
            try {
                if (result.status !== 0) throw new Error(result.error?.message || result.stderr?.trim() || result.signal);
                verdict = JSON.parse(result.stdout);
            } catch (error) {
                verdict = {stage: 'audit-error', diagnostic: diagnostic(error)};
            }
            await appendFile(output, JSON.stringify({index: Number(first) + i, id: row.id, ...verdict}) + '\n');
            // A timed-out process is still a recorded failure. The parent owns
            // the enclosing temp directory and removes any remaining files.
        }
    }
} finally {
    await rm(workspace, {force: true, recursive: true});
}
