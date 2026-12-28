// SPDX-License-Identifier: MPL-2.0
import {execFileSync} from 'node:child_process';
import {copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename, dirname, join, resolve} from 'node:path';
import {nativeProject} from '../index.mjs';
import {buildCompiledProgram, compileCompiledRuntime} from '../compiled/build.mjs';
import {sha256} from '../setup.mjs';

const run = (tool, args) => execFileSync(tool, args, {encoding: 'utf8', maxBuffer: 32 * 1024 * 1024}).trim();
const sdl = variable => run('pkg-config', ['--variable=' + variable, 'sdl2']);

async function macApp (app, binary, notices) {
    const contents = join(app, 'Contents');
    const frameworks = join(contents, 'Frameworks');
    const macOS = join(contents, 'MacOS');
    const resources = join(contents, 'Resources');
    for (const dir of [frameworks, macOS, resources]) await mkdir(dir, {recursive: true});
    const executable = join(macOS, 'Arcade');
    const installNames = run('otool', ['-L', binary]).split('\n').slice(1).map(line => line.trim().split(' (')[0]);
    const original = installNames.find(name => /\/libSDL2[^/]*\.dylib$/.test(name));
    if (!original) throw new Error('Expected the SDL2 dynamic library in the executable');
    const library = basename(original);
    const embedded = join(frameworks, library);
    await copyFile(join(sdl('libdir'), library), embedded);
    await copyFile(binary, executable);
    const location = '@executable_path/../Frameworks/' + library;
    run('install_name_tool', ['-id', location, embedded]);
    run('install_name_tool', ['-change', original, location, executable]);
    await writeFile(join(contents, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>Arcade</string>
<key>CFBundleIdentifier</key><string>org.crisp.arcade.desktop</string>
<key>CFBundleName</key><string>Arcade</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleVersion</key><string>1</string>
<key>NSHighResolutionCapable</key><true/>
</dict></plist>
`);
    await writeFile(join(resources, 'NOTICES.txt'), notices);
    run('codesign', ['--force', '--sign', '-', embedded]);
    run('codesign', ['--force', '--sign', '-', app]);
    run('codesign', ['--verify', '--deep', '--strict', app]);
    return executable;
}

async function windowsPackage (folder, binary, notices) {
    const bin = join(dirname(sdl('libdir')), 'bin');
    const available = new Map((await readdir(bin)).map(name => [name.toLowerCase(), name]));
    const executable = join(folder, 'Arcade.exe');
    await copyFile(binary, executable);
    const copied = new Set();
    const inspect = [executable];
    while (inspect.length) {
        const imports = run('objdump', ['-p', inspect.pop()]);
        for (const [, dll] of imports.matchAll(/DLL Name:\s+([^\s]+)/gi)) {
            const name = available.get(dll.toLowerCase());
            if (!name || copied.has(name)) continue;
            const bundled = join(folder, name);
            await copyFile(join(bin, name), bundled);
            copied.add(name);
            inspect.push(bundled);
        }
    }
    if (![...copied].some(name => name.toLowerCase() === 'sdl2.dll')) throw new Error('Could not package SDL2.dll');
    await writeFile(join(folder, 'NOTICES.txt'), notices);
    return executable;
}

/** Build a development package for the current desktop architecture. */
export async function buildDesktop (input, output) {
    const platform = process.platform;
    if (!(platform === 'darwin' && process.arch === 'arm64' || platform === 'win32' && process.arch === 'x64'))
        throw new Error('Use Apple Silicon macOS or x64 Windows. Use linux for Linux builds.');
    if (platform === 'darwin' && !output.endsWith('.app')) throw new Error('Choose a new .app path.');
    const {c, notices, program} = await nativeProject(input);
    const path = resolve(output);
    const temporary = await mkdtemp(join(tmpdir(), 'arcade-desktop-'));
    try {
        const {elfPath} = await buildCompiledProgram(c, join(temporary, 'game'), compileCompiledRuntime(temporary));
        await mkdir(path);
        try {
            const noticeFile = process.env.CRISP_SDL2_LICENSE || join(dirname(sdl('libdir')), 'LICENSE.txt');
            const sdlNotice = await readFile(noticeFile, 'utf8');
            const combined = notices + '\n\nSDL2\n====\n\n' + sdlNotice;
            const executable = await (platform === 'darwin' ? macApp : windowsPackage)(path, elfPath, combined);
            return {platform, arch: process.arch, executable, program, sha256: sha256(await readFile(executable))};
        } catch (error) {
            await rm(path, {force: true, recursive: true});
            throw error;
        }
    } finally {
        await rm(temporary, {force: true, recursive: true});
    }
}
