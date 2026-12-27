// SPDX-License-Identifier: MPL-2.0
// Sources of the extensions a project names, as PXT installs them. GitHub
// packages come from a local cache and must match extension-lock.json; packages
// of the pinned Arcade SDK come from its target bundle. Nothing here uses the network.
import {createHash} from 'node:crypto';
import {existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {EXTENSION_TABLE, VENDORED_EXTENSIONS} from './pxt/glue.js';
import {parseGithubSpec, RAW_BASE} from './pxt/extension-fetch.js';

export const extensionCache = () => process.env.BW_ARCADE_EXTENSION_CACHE || join(process.cwd(), '.cache/arcade-extensions');
const locked = () => lock ??= JSON.parse(readFileSync(new URL('extension-lock.json', import.meta.url), 'utf8')).extensions;
let lock;
/** Metadata for the source the compiler actually used. Bundled packages
 * take precedence over the external lock and never require a cache. */
export function lockedExtension (spec) {
    const parsed = parseGithubSpec(spec);
    if (!parsed) return null;
    const index = EXTENSION_TABLE.findIndex(e => e.repo === parsed.repo && e.refs.includes(parsed.ref));
    if (index >= 0) return VENDORED_EXTENSIONS[index];
    const key = `${parsed.repo}#${parsed.ref}`;
    return Object.hasOwn(locked(), key) ? locked()[key] : null;
}

export const extensionFile = (entry, name) => join(extensionCache(), entry.commit,
    createHash('sha256').update(`${entry.repo}/${name}`).digest('hex'));

function readLocked (entry, name) {
    const path = extensionFile(entry, name);
    if (!existsSync(path)) {
        throw new Error(`Arcade extension ${entry.repo} at ${entry.commit} is not in the local cache. Supply the checked extension cache.`);
    }
    const bytes = readFileSync(path);
    if (createHash('sha256').update(bytes).digest('hex') !== entry.files[name]) {
        throw new Error(`Cached Arcade extension file ${entry.repo}/${name} differs from extension-lock.json.`);
    }
    return bytes.toString('utf8');
}

/** Compile options that let the pinned PXT read the same locked sources offline. */
export const lockedExtensionOptions = Object.freeze({fetchExtensions: true, fetch: async url => {
    const path = String(url).startsWith(RAW_BASE) ? String(url).slice(RAW_BASE.length) : '';
    for (const [key, entry] of Object.entries(locked())) {
        const [repo, ref] = key.split('#');
        const [owner, project, ...folder] = repo.split('/');
        const base = [owner, project, ref || 'HEAD', ...folder, ''].join('/');
        if (!path.startsWith(base) || !Object.hasOwn(entry.files, path.slice(base.length))) continue;
        return new Response(readLocked(entry, path.slice(base.length)));
    }
    return new Response('', {status: 404});
}});
