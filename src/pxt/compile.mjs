// SPDX-License-Identifier: MPL-2.0
import vm from 'node:vm';
import util from 'node:util';
import {createHash} from 'node:crypto';
import {readSDK} from '../setup.mjs';
import {PXT_GLUE_JS, onDemandExtensions} from './glue.js';
import {lockedExtensionOptions} from '../extensions.mjs';

// PXT retains compiler and package state. Start a fresh context for every project.
export async function compile (files, firmware) {
    const sdk = readSDK();
    const quiet = () => {};
    const sb = {
        setTimeout, clearTimeout, setInterval, clearInterval, setImmediate, clearImmediate,
        // crypto: the glue's emulatorBase hashes a base with crypto.subtle, as the browser worker does.
        TextEncoder: util.TextEncoder, TextDecoder: util.TextDecoder, Buffer, atob, crypto: globalThis.crypto,
        console: {log: quiet, debug: quiet, info: quiet, warn: quiet, error: quiet},
        pxtTargetBundle: JSON.parse(sdk['target.json'].toString())
    };
    sb.global = sb;
    sb.self = sb;
    sb.eval = src => vm.runInContext(src, sb, {filename: 'eval'});
    vm.createContext(sb, {codeGeneration: {strings: false, wasm: false}});
    const workerBytes = sdk['pxtworker.js'];
    sb.__bwOriginalWorkerSha256 = createHash('sha256').update(workerBytes).digest('hex');
    vm.runInContext(workerBytes.toString('utf8'), sb, {filename: 'pxtworker.js'});
    vm.runInContext(PXT_GLUE_JS, sb, {filename: 'pxt-glue.js'});
    const {extensions, refused} = await onDemandExtensions('arcade', files, true, lockedExtensionOptions.fetch);
    const result = await sb.bwMakeCode.compile(files, {
        native: Boolean(firmware), projectInputs: false, hwVariant: firmware?.variant ?? '',
        embedSource: null, getBaseHex: firmware?.getBaseHex ?? (async () => null),
        extensions: extensions.map(({id, repo, refs, targets, files}) => ({id, repo, refs, targets, files}))
    });
    return {...JSON.parse(JSON.stringify(result)), fetchRefusals: refused};
}
