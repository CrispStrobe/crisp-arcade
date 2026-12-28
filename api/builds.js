// SPDX-License-Identifier: MPL-2.0
import {createHash, timingSafeEqual} from 'node:crypto';

const repository = 'CrispStrobe/crisp-arcade';
const workflow = 'build-sample.yml';
const github = 'https://api.github.com/repos/' + repository;
const catalog = {
    samples: ['beacon-shift', 'star-ferry'],
    targets: ['linux', 'web', 'android', 'macos', 'windows', 'ios-simulator', 'ios-device'],
    firmwareDemo: 'https://crispstrobe.github.io/crisp-arcade/targets/'
};
const response = (data, status = 200, headers = {}) =>
    Response.json(data, {status, headers: {'cache-control': 'no-store', ...headers}});
const hash = text => createHash('sha256').update(text).digest();
const validId = id => Number.isSafeInteger(id) && id > 0;
const runURL = id => 'https://github.com/' + repository + '/actions/runs/' + id;

async function readRequest(request) {
    const reader = request.body?.getReader();
    if (!reader) throw new Error('Empty request');
    const chunks = [];
    let size = 0;
    try {
        for (;;) {
            const {done, value} = await reader.read();
            if (done) break;
            size += value.byteLength;
            if (size > 1024) throw new RangeError('Request is too large');
            chunks.push(value);
        }
        return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } finally {
        await reader.cancel();
    }
}

export function createBuildHandler({settings = process.env, fetcher = fetch} = {}) {
    return async function builds(request) {
        const {searchParams} = new URL(request.url);
        const id = searchParams.get('id');
        if (request.method === 'GET' && id === null) {
            return response({...catalog, submissions: Boolean(settings.ARCADE_API_KEY),
                needsActionsCredential: !settings.ARCADE_ACTIONS_TOKEN});
        }
        if (!['GET', 'POST'].includes(request.method)) return response({error: 'Method not allowed'}, 405, {allow: 'GET, POST'});
        if (!settings.ARCADE_API_KEY) return response({error: 'Build submissions are unavailable'}, 503);
        if (!timingSafeEqual(hash(request.headers.get('authorization') ?? ''), hash('Bearer ' + settings.ARCADE_API_KEY))) {
            return response({error: 'Unauthorized'}, 401, {'www-authenticate': 'Bearer'});
        }
        // Caller-supplied repository credentials are only forwarded to GitHub.
        const token = settings.ARCADE_ACTIONS_TOKEN ?? request.headers.get('x-arcade-actions-token');
        if (!token || token.length > 256 || !/^[a-zA-Z0-9_]+$/.test(token))
            return response({error: 'A repository Actions credential is required'}, 401);
        const headers = {authorization: 'Bearer ' + token,
            accept: 'application/vnd.github+json', 'x-github-api-version': '2026-03-10'};
        const options = {headers, redirect: 'error', signal: AbortSignal.timeout(10000)};
        try {
            if (request.method === 'POST') {
                if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json')
                    return response({error: 'Expected application/json'}, 415);
                let payload;
                try {
                    payload = await readRequest(request);
                } catch (error) {
                    return error instanceof RangeError ?
                        response({error: 'Request is too large'}, 413) : response({error: 'Invalid JSON'}, 400);
                }
                if (!payload || Object.keys(payload).length !== 2 ||
                    !catalog.samples.includes(payload.sample) || !catalog.targets.includes(payload.target)) {
                    return response({error: 'Choose a supported sample and target'}, 400);
                }
                const dispatch = await fetcher(github + '/actions/workflows/' + workflow + '/dispatches', {
                    ...options, method: 'POST', headers: {...headers, 'content-type': 'application/json'},
                    body: JSON.stringify({ref: 'main', inputs: {sample: payload.sample, target: payload.target}})
                });
                if (dispatch.status !== 200) return response({error: 'Build worker did not confirm a job'}, 502);
                const {workflow_run_id: job} = await dispatch.json();
                if (!validId(job)) return response({error: 'Missing build job ID'}, 502);
                const status = '/api/builds?id=' + job;
                return response({id: job, status, run: runURL(job)}, 202, {location: status});
            }
            const job = Number(id);
            if (!/^\d{1,16}$/.test(id) || !validId(job)) return response({error: 'Invalid build ID'}, 400);
            const lookup = await fetcher(github + '/actions/runs/' + job, options);
            if (lookup.status === 404) return response({error: 'No such build'}, 404);
            if (!lookup.ok) return response({error: 'Build status unavailable'}, 502);
            const run = await lookup.json();
            if (run.id !== job || run.path !== '.github/workflows/' + workflow || run.head_branch !== 'main' ||
                run.event !== 'workflow_dispatch') return response({error: 'No such build'}, 404);
            return response({id: job, status: run.status, conclusion: run.conclusion, revision: run.head_sha,
                run: runURL(job), artifacts: run.conclusion === 'success' ? runURL(job) + '#artifacts' : null});
        } catch {
            return response({error: 'Build service unavailable'}, 502);
        }
    };
}

export default {fetch: createBuildHandler()};
