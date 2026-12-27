// SPDX-License-Identifier: MPL-2.0
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {mkdir, mkdtemp, rename, rm, writeFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {dirname, join} from 'node:path';

export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const packages = [
    {
        name: 'pxt-arcade', version: '4.2.1', sha: 'd403926da1c96dd71a696f0182dbdd82b97babb9d0de9281b8e2a6b67c57cf32',
        files: [
            ['built/target.json', 'target.json', '6f35aadf1456436b3318d2f2339cc3d1add6e6c3b0bf8566f86d7f7bb4f7722e'],
            ['LICENSE', 'LICENSE-pxt-arcade.txt', '27ebda9d51f0a56b7e281ccd8230a27236dcb51c05f64b07869ecf6e965d68b0']
        ]
    },
    {
        name: 'pxt-core', version: '13.2.1', sha: 'e2c4c2a3f353f02abff1eff98ad066eab28e643311d0688961fb8b0388578033',
        files: [
            ['built/web/pxtworker.js', 'pxtworker.js', '1d9e73fd4bc0c0939b938395537ff1934b398654f9026f88e9293c32ea5acb0e'],
            ['LICENSE', 'LICENSE-pxt-core.txt', '4d0502953fdb7784a9ca9e1f7e93da5db076de7c52456d6a2a666327a1a9981d']
        ]
    }
];

export const sdkDirectory = () => process.env.CRISP_ARCADE_SDK ||
    join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'crisp-arcade', '4.2.1-13.2.1');

function check (bytes, hash, name) {
    if (sha256(bytes) !== hash) throw new Error('SDK checksum mismatch for ' + name);
    return bytes;
}

export function readSDK (directory = sdkDirectory()) {
    const data = {};
    for (const {files} of packages) {
        for (const [, name, hash] of files) {
            const file = join(directory, name);
            try {
                data[name] = check(readFileSync(file), hash, name);
            } catch (error) {
                if (error.code === 'ENOENT') throw new Error('Missing SDK file ' + file + '. Run crisp-arcade setup.', {cause: error});
                throw error;
            }
        }
    }
    return data;
}

/** Only an explicit setup contacts npm. Never extract paths from the tarball to disk. */
export async function setup (directory = sdkDirectory()) {
    try {
        readSDK(directory);
        return directory;
    } catch (error) {
        if (error.cause?.code !== 'ENOENT') throw error;
    }
    await mkdir(dirname(directory), {recursive: true});
    const temp = await mkdtemp(join(dirname(directory), '.arcade-'));
    try {
        for (const {name, version, files, sha} of packages) {
            const url = `https://registry.npmjs.org/${name}/-/${name}-${version}.tgz`;
            const response = await fetch(url, {signal: AbortSignal.timeout(120000)});
            if (!response.ok) throw new Error(`${url} returned ${response.status}`);
            const archive = check(Buffer.from(await response.arrayBuffer()), sha, url);
            for (const [member, filename, hash] of files) {
                const bytes = execFileSync('tar', ['-xzOf', '-', 'package/' + member],
                    {input: archive, maxBuffer: 32 * 1024 * 1024});
                await writeFile(join(temp, filename), check(bytes, hash, filename));
            }
        }
        await rename(temp, directory);
        return directory;
    } finally {
        await rm(temp, {recursive: true, force: true});
    }
}
