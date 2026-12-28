// SPDX-License-Identifier: MPL-2.0
import {execFileSync} from 'node:child_process';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

export const hostDirectory = dirname(fileURLToPath(import.meta.url));

const output = (command, args) => execFileSync(command, args, {encoding: 'utf8'});

export function compilerConfig (runtimeDirectory = hostDirectory, cc = process.env.BW_ARCADE_PROBE_CC || 'cc', run = output) {
    if (!['linux', 'darwin', 'win32'].includes(process.platform))
        throw new Error('The SDL exporter supports Linux, macOS and Windows build hosts.');
    const prefix = process.platform === 'linux' && process.env.BW_ARCADE_PROBE_SDL_PREFIX;
    const sdlFlags = kind => run('pkg-config', [kind, 'sdl2']).trim().split(/\s+/).filter(Boolean);
    const triplet = prefix ? run(cc, ['-dumpmachine']).trim() : '';
    // Debian places SDL's configuration header under its multiarch triplet.
    // Clang can report an additional vendor component in the equivalent target.
    const multiarch = triplet.replace(/-(?:pc|unknown)(?=-linux)/, '');
    const includes = prefix ? [
        '-I' + join(prefix, 'usr/include/SDL2'),
        ...[...new Set([triplet, multiarch])].map(target => '-I' + join(prefix, 'usr/include', target))
    ] : sdlFlags('--cflags');
    const windows = process.platform === 'win32';
    // SDL_main is replaced by the Windows Unicode entry point in host.c.
    const libraries = prefix ? ['-l:libSDL2-2.0.so.0'] :
        sdlFlags('--libs').filter(flag => !windows || !['-lSDL2main', '-mwindows'].includes(flag));
    if (windows) libraries.push('-municode');
    if (process.platform === "darwin") libraries.push("-Wl,-headerpad_max_install_names");
    return {cc, flags: ['-std=c11', '-O2', '-Wall', '-Wextra', '-Werror', '-I' + runtimeDirectory, ...includes], libraries};
}
