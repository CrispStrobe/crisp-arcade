// SPDX-License-Identifier: MPL-2.0
import {fetchMakeCodeExtensions, projectDependencies, unresolvedGithubDependencies} from './extension-fetch.js';
import {readFileSync} from 'node:fs';

export const VENDORED_EXTENSIONS = JSON.parse(readFileSync(new URL('../../vendor/extensions/arcade.json', import.meta.url)));
export const EXTENSION_TABLE = Object.freeze(VENDORED_EXTENSIONS.map(e => ({
    id: e.id,
    repo: e.repo.toLowerCase(),
    refs: [e.tag, e.commit, ...(e.untagged ? [''] : [])],
    targets: [e.target || 'microbit'],
    // `native`: the Arcade translator handles this package's API at its call sites
    // (generated adapters); every other vendored package is translated from source.
    native: e.native === true,
    files: Object.fromEntries(Object.entries(e.files).map(([name, f]) => [name, f.text]))
})));

export const PXT_GLUE_JS = `
var bwMakeCode = {
    netAttempts: [],
    configured: false,
    extensions: ${JSON.stringify(EXTENSION_TABLE)},
    // id -> files, for the compile in progress: what pkgOverrideAsync answers.
    overrides: {},
    // A project's dependencies against the vendored extensions. Every
    // github: dependency is either served from the vendored source (its own
    // github: dependencies too) or listed as unresolved — pxt then asks the
    // network for it, is refused and counted, and compile() names it.
    // \`extra\`: extensions fetched on demand for this compile (extension-fetch.js).
    // pxt also loads the extensions the project itself lists under testDependencies.
    projectDependencies: function (cfg) {
        var deps = Object.assign({}, cfg.dependencies), more = cfg.testDependencies || {};
        for (var id in more) if (more[id] !== '*') deps[id] = more[id];
        return deps;
    },
    // pxt's own rule for a package that is asked for again under another version: the
    // loaded one stays if either is a file: reference, or if it is the same repository
    // and not older. Tags that are no version numbers, such as commits, compare as text.
    keepsLoadedVersion: function (loaded, wanted) {
        if (/^target:file:/.test(loaded) || /^target:file:/.test(wanted)) return true;
        var a = /^github:([^#]+)#(.+)$/.exec(loaded), b = /^github:([^#]+)#(.*)$/.exec(wanted);
        return !!a && !!b && a[1] === b[1] && (!b[2] || pxt.semver.strcmp(a[2], b[2]) >= 0);
    },
    resolveExtensions: function (deps, target, extra) {
        var table = bwMakeCode.extensions.concat(extra || []);
        var overrides = Object.create(null), requested = Object.create(null), unresolved = [], queue = [];
        // Depth first, as pxt loads them: which version of a package is met first decides.
        var push = function (d) { queue = Object.keys(d).map(function (k) { return [k, String(d[k])]; }).concat(queue); };
        push(deps || {});
        while (queue.length) {
            var dep = queue.shift(), id = dep[0], spec = dep[1];
            var m = /^github:([^#]+?)(?:#(.+))?$/i.exec(spec);
            if (!m && /^github:/i.test(spec)) {
                var unsupported = new Error('Unsupported MakeCode dependency identity for ' + id + ' (' + spec + ')');
                unsupported.code = 'UNSUPPORTED_EXTENSION';unsupported.extensions = [id + ' (' + spec + ')'];throw unsupported;
            }
            var repo = m ? m[1].toLowerCase().replace(/[/]$/, '').replace(/\\.git$/, '') : null;
            var ref = m ? m[2] || '' : null;
            var identity = m ? 'github:' + repo + '#' + ref : 'target:' + spec;
            if (Object.prototype.hasOwnProperty.call(requested,id) && requested[id] !== identity) {
                if (bwMakeCode.keepsLoadedVersion(requested[id], identity)) continue;
                var conflict = new Error('Conflicting MakeCode dependency identity for ' + id + ': ' + requested[id] + ' versus ' + identity);
                conflict.code = 'DEPENDENCY_CONFLICT';conflict.extensions = [id];throw conflict;
            }
            requested[id] = identity;
            if (!m || Object.prototype.hasOwnProperty.call(overrides,id)) continue;
            var hit = null;
            for (var i = 0; i < table.length; i++) {
                var e = table[i];
                if (e.repo === repo && e.refs.indexOf(ref) >= 0 && e.targets.indexOf(target) >= 0) {
                    if (hit) {
                        var ambiguous = new Error('Ambiguous MakeCode dependency source for ' + id + ' (' + spec + ')');
                        ambiguous.code = 'AMBIGUOUS_EXTENSION';ambiguous.extensions = [id];throw ambiguous;
                    }
                    hit = e;
                }
            }
            if (!hit) { unresolved.push(id + ' (' + spec + ')'); continue; }
            overrides[id] = hit.files;
            push(JSON.parse(hit.files['pxt.json']).dependencies);
        }
        return {overrides: overrides, unresolved: unresolved, identities: requested};
    },
    configure: function () {
        if (bwMakeCode.configured) return;
        pxt.setupSimpleCompile({
            cacheGet: function () { return Promise.resolve(null); },
            cacheSet: function () { return Promise.resolve(); },
            httpRequestAsync: function (o) {
                bwMakeCode.netAttempts.push(o && o.url);
                return Promise.reject(new Error('offline: ' + (o && o.url)));
            },
            // A vendored extension's source, else pxt's own lookup (the target
            // bundle for core, radio…; the network — refused — for anything else).
            pkgOverrideAsync: function (id) { return Promise.resolve(bwMakeCode.overrides[id] || null); }
        });
        // The package config is fetched from the cloud on every compile otherwise.
        pxt.packagesConfigAsync = function () { return Promise.resolve({}); };
        pxt.setupWebConfig({cdnUrl: 'https://offline.invalid'});
        bwMakeCode.configured = true;
    },
    // The EMULATOR's base check, inside the worker: the served bytes' sha256
    // must be one of the bases base-licences.js classifies 'clean' (the list
    // comes with the request). Anything else — an official base with Nordic's
    // SoftDevice in it, unknown bytes — is refused BEFORE pxt links onto it;
    // the page names the reason (emulatorBaseVerdict).
    emulatorBase: async function (text, cleanSha256s) {
        var digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
        var hex = Array.prototype.map.call(new Uint8Array(digest), function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join('');
        if ((cleanSha256s || []).indexOf(hex) < 0) {
            var e = new Error('firmware base ' + hex + ' is not a clean emulator base');
            e.code = 'BASE_REFUSED';
            e.baseSha256 = hex;
            throw e;
        }
        return text;
    },
    compile: async function (files, opts) {
        opts = opts || {};
        bwMakeCode.configure();
        var before = bwMakeCode.netAttempts.length;
        var cfg = JSON.parse(files['pxt.json']);
        var generatedRootFiles = {};
        var generatedRootProvenance = [];
        var authoredFiles = files;
        for (var rootName of (cfg.files || [])) {
            if (!/\\.g\\.jres$/.test(rootName) || typeof authoredFiles[rootName] !== 'string') continue;
            var companion = rootName.replace(/\\.jres$/, '.ts');
            if (Object.prototype.hasOwnProperty.call(authoredFiles, companion)) continue;
            var rootGallery = JSON.parse(authoredFiles[rootName]);
            var hasTiles = Object.keys(rootGallery).some(function (key) {
                var entry = rootGallery[key];
                return key !== '*' && entry && (entry.tilemapTile === true || entry.mimeType === 'application/mkcd-tilemap');
            });
            var hasImages = rootName === 'images.g.jres' || Object.keys(rootGallery).some(function (key) {
                var entry = rootGallery[key];
                return key !== '*' && entry && !entry.tilemapTile && entry.mimeType &&
                    entry.mimeType !== 'application/mkcd-tilemap';
            });
            var emitted = [];
            for (var emitter of (hasTiles ? ['emitTilemapsFromJRes'] : []).concat(hasImages ? ['emitProjectImages'] : [])) {
                var text = pxt[emitter](rootGallery);
                if (typeof text !== 'string') throw new Error('Original PXT asset emitter did not return TypeScript');
                emitted.push(text);
                generatedRootProvenance.push({input: rootName, file: companion, emitter: 'pxt.' + emitter,
                    versions: Object.assign({}, pxt.appTarget.versions || {}),
                    workerSha256: typeof __bwOriginalWorkerSha256 === 'string' ? __bwOriginalWorkerSha256 : null});
            }
            if (emitted.length) generatedRootFiles[companion] = emitted.join('\\n');
        }
        cfg.files = Object.keys(generatedRootFiles).concat(cfg.files || []);
        files = Object.assign({}, authoredFiles, generatedRootFiles);
        cfg.binaryonly = true;
        files = Object.assign({}, files, {'pxt.json': JSON.stringify(cfg, null, 4)});
        if (files['main.ts'] === undefined) files['main.ts'] = '';
        var ext = bwMakeCode.resolveExtensions(bwMakeCode.projectDependencies(cfg), pxt.appTarget && pxt.appTarget.id, opts.extensions);
        bwMakeCode.overrides = ext.overrides;
        var copts;
        try {
            if (pxt.simpleInstallPackagesAsync) await pxt.simpleInstallPackagesAsync(files);
            // Arcade hardware: 'rp2040', 'samd51'... selects the hw---<variant> package
            // (and with it the C++ runtime and the firmware base). '' = the default.
            pxt.setHwVariant(opts.hwVariant || '');
            // A multi-variant target (micro:bit: mbdal = V1, mbcodal = V2) builds
            // EVERY variant into one universal .hex by default; 'mbcodal' builds only
            // that one — the emulator runs a V2 image, on a Bluetooth-free base
            // (compileMakeCodeForEmulator), and has no use for the V1 half. null = all.
            pxt.setAppTargetVariant(opts.appVariant || null);
            copts = await pxt.simpleGetCompileOptionsAsync(files, {native: !!opts.native});
        } catch (err) {
            // A GitHub extension this build does not carry: pxt went to the
            // network for it (refused, counted above). Say which one.
            if (ext.unresolved.length && bwMakeCode.netAttempts.length > before) {
                var ne = new Error('MakeCode extension not available offline: ' + ext.unresolved.join(', ') +
                    ' — this build vendors ' + bwMakeCode.extensions.map(function (x) { return x.repo; }).join(', '));
                ne.code = 'NO_EXTENSION';
                ne.extensions = ext.unresolved;
                throw ne;
            }
            throw err;
        }
        // Preparation uses PXT's real package loading and asset-pack generation
        // without claiming that the user's program compiled or ran.
        if (opts.projectInputs) {
            var packageInputs = {};
            var resourceIds = {};
            var collectResources = function (source, config, namespace) {
                var owned = {};
                for (var index = 0; index < (config.files || []).length; index++) {
                    var name = config.files[index];
                    if (!/\\.jres$/.test(name) || typeof source[name] !== 'string') continue;
                    var gallery = JSON.parse(source[name]);
                    if (namespace !== null) gallery = pxt.emitGalleryDeclarations(gallery, namespace)[0];
                    var parsed = pxt.Package.prototype.parseJRes.call({
                        getFiles: function () { return ['resources.jres']; },
                        readFile: function () { return JSON.stringify(gallery); }
                    }, {});
                    for (var key in parsed) { resourceIds[key] = true; owned[key] = true; }
                }
                return Object.keys(owned);
            };
            var rootResourceIds = collectResources(files, cfg, null);
            for (var id in ext.overrides) {
                var prefix = 'pxt_modules/' + id + '/';
                var inputs = {};
                for (var name in copts.fileSystem) {
                    if (name.indexOf(prefix) === 0) inputs[name.slice(prefix.length)] = copts.fileSystem[name];
                }
                var config = JSON.parse(ext.overrides[id]['pxt.json']);
                var namespace = null;
                if (config.assetPack) {
                    var match = /(?:^|\\n)namespace ([\\w.$]+) \\{/.exec(inputs['gallery.ts'] || '');
                    var hasResources = (config.files || []).some(function (name) {
                        return /\\.jres$/.test(name) && typeof ext.overrides[id][name] === 'string' &&
                            Object.keys(JSON.parse(ext.overrides[id][name])).some(function (key) { return key !== '*'; });
                    });
                    if (!match && hasResources) throw new Error('Cannot identify original asset-pack namespace: ' + id);
                    namespace = match ? match[1] : '';
                }
                var ownedResources = collectResources(ext.overrides[id], config, namespace);
                var vendored = bwMakeCode.extensions.some(function (entry) { return entry.native === true && entry.files === ext.overrides[id]; });
                packageInputs[id] = {files: inputs, identity: ext.identities[id], dependencyConfig: config, assetPack: config.assetPack === true, assetNamespace: namespace,
                    vendored: vendored, resourceIds: ownedResources,
                    sourceFiles: (copts.sourceFiles || []).filter(function (name) {
                    return name.indexOf(prefix) === 0;
                }).map(function (name) { return name.slice(prefix.length); })};
            }
            var sourceOrder = [];
            for (var index = 0; index < (copts.sourceFiles || []).length; index++) {
                var path = copts.sourceFiles[index];
                for (var id in packageInputs) {
                    var prefix = 'pxt_modules/' + id + '/';
                    if (path.indexOf(prefix) === 0) sourceOrder.push({id: id, file: path.slice(prefix.length)});
                }
            }
            var resources = {};
            for (var key in resourceIds) if (copts.jres && copts.jres[key]) resources[key] = copts.jres[key];
            // MainPackage.getJRes snapshots the effective palette actually
            // consumed by this compilation. appTarget.runtime may subsequently
            // change as PXT visits packages, so prefer the compiler resource.
            var originalPalette = copts.jres && copts.jres.__palette;
            var paletteHex = originalPalette && originalPalette.dataEncoding === 'hex' && originalPalette.data;
            var runtime = pxt.appTarget && pxt.appTarget.runtime;
            var palette = typeof paletteHex === 'string' && /^(?:[0-9a-f]{6})+$/i.test(paletteHex) ?
                paletteHex.match(/.{6}/g).map(function (color) { return '#' + color; }) :
                runtime && Array.isArray(runtime.palette) ? runtime.palette.slice() : null;
            var runtimeConfig = {palette: palette};
            return {target:pxt.appTarget.id,inputFiles:Object.assign({},authoredFiles),dependencyBindings:ext.identities,
                packages: packageInputs, sourceOrder: sourceOrder, jres: resources, runtimeConfig: runtimeConfig,
                rootResourceIds: rootResourceIds, generatedRootFiles: generatedRootFiles,
                generatedRootProvenance: generatedRootProvenance,
                netAttempts: bwMakeCode.netAttempts.slice(before)};
        }
        if (opts.native && copts.extinfo && copts.extinfo.sha) {
            var infos = [copts.extinfo].concat((copts.otherMultiVariants || []).map(function (v) { return v.extinfo; }));
            for (var i = 0; i < infos.length; i++) {
                var hex = await opts.getBaseHex(infos[i].sha);
                if (!hex) {
                    var e = new Error('no precompiled firmware base for this package set (' + infos[i].sha + ')');
                    e.code = 'NO_BASE_HEX';
                    e.sha = infos[i].sha;
                    throw e;
                }
                infos[i].hexinfo = {hex: hex.split(/\\r?\\n/)};
            }
        }
        if (opts.native && opts.embedSource) {
            // The project, embedded the way MakeCode's editor embeds it, so the
            // .hex opens as this PROJECT in makecode.microbit.org (and in our own
            // importer). binaryonly above stops pxt doing it from the package;
            // the compiler still places it — in flash when it fits, else as
            // records after the image. Uncompressed: pxt's importer accepts that.
            copts.embedMeta = JSON.stringify({
                name: opts.embedSource.name || 'project',
                eURL: opts.embedSource.editorUrl || '',
                eVER: (pxt.appTarget.versions && pxt.appTarget.versions.target) || '',
                pxtTarget: pxt.appTarget.id
            });
            copts.embedBlob = ts.pxtc.encodeBase64(ts.pxtc.Util.toUTF8(JSON.stringify(opts.embedSource.files)));
        }
        var res = pxtc.service.performOperation('compile', {options: copts});
        return {
            success: !!res.success,
            extensionSpecs: Object.keys(ext.overrides).map(function (id) {
                return ext.identities[id].replace(/#$/, '');
            }),
            outfiles: res.outfiles || {},
            sourceMap: res.sourceMap,
            generatedRootFiles: generatedRootFiles, generatedRootProvenance: generatedRootProvenance,
            diagnostics: (res.diagnostics || []).map(function (d) {
                var m = d.messageText;
                while (m && typeof m === 'object') m = m.messageText;
                return {file: d.fileName, line: d.line, column: d.column, message: String(m || '')};
            }),
            netAttempts: bwMakeCode.netAttempts.slice(before)
        };
    }
};
`;

export async function onDemandExtensions (target, files, enabled, fetch, fetchOptions, signal) {
    signal?.throwIfAborted();
    let deps;
    try { deps = projectDependencies(JSON.parse(files['pxt.json'])); } catch { return {extensions: [], refused: []}; }
    if (!unresolvedGithubDependencies(deps, target, EXTENSION_TABLE).length) return {extensions: [], refused: []};
    if (!enabled) return {extensions: [], refused: [], disabled: true};
    const options = {...(fetch ? {fetch} : {}), ...fetchOptions};
    if (signal) {
        const fetcher = options.fetch || ((url, opts) => globalThis.fetch(url, opts));
        options.fetch = url => {
            signal.throwIfAborted();
            return fetcher(url, {signal});
        };
    }
    const extensions = await fetchMakeCodeExtensions({dependencies: deps, target, table: EXTENSION_TABLE, ...options});
    signal?.throwIfAborted();
    return extensions;
}
