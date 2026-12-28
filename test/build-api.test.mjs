// SPDX-License-Identifier: MPL-2.0
import assert from 'node:assert/strict';
import test from 'node:test';
import {createBuildHandler} from '../api/builds.js';

const url = 'https://builds.example/api/builds';
const settings = {ARCADE_API_KEY: 'test-secret', ARCADE_ACTIONS_TOKEN: 'test_actions'};
const headers = {'authorization': 'Bearer test-secret', 'content-type': 'application/json'};
const post = (body, options = headers) =>
    new Request(url, {method: 'POST', headers: options, body: JSON.stringify(body)});
const sample = {sample: 'beacon-shift', target: 'linux'};

test('catalog is public and the unconfigured API cannot dispatch builds', async () => {
    const build = createBuildHandler({settings: {}, fetcher: () => assert.fail('Unexpected upstream request')});
    const catalog = await (await build(new Request(url))).json();
    assert.equal(catalog.submissions, false);
    assert.deepEqual(catalog.targets, ['linux', 'web', 'android', 'macos', 'windows', 'ios-simulator', 'ios-device']);
    assert.equal((await build(post(sample))).status, 503);
});

test('rejects unauthorized requests and inputs outside the sample and target catalog', async () => {
    const build = createBuildHandler({settings, fetcher: () => assert.fail('Unexpected upstream request')});
    assert.equal((await build(post(sample, {'content-type': 'application/json'}))).status, 401);
    assert.equal((await build(post({...sample, target: 'arbitrary'}))).status, 400);
    assert.equal((await build(post({...sample, source: 'a'}))).status, 400);
    assert.equal((await build(post({...sample, sample: 'x'.repeat(1024)}))).status, 413);
    assert.equal((await build(new Request(url + '?id=1e2', {headers}))).status, 400);
});

test('dispatches only the configured workflow and returns its actual run ID', async () => {
    const build = createBuildHandler({settings, fetcher: async (target, options) => {
        assert.equal(target, 'https://api.github.com/repos/CrispStrobe/crisp-arcade/actions/workflows/build-sample.yml/dispatches');
        assert.equal(options.headers.authorization, 'Bearer test_actions');
        assert.deepEqual(JSON.parse(options.body), {ref: 'main', inputs: sample});
        return Response.json({workflow_run_id: 123});
    }});
    const result = await build(post(sample));
    assert.equal(result.status, 202);
    assert.equal(result.headers.get('location'), '/api/builds?id=123');
    assert.equal((await result.json()).id, 123);
});

test('reports artifacts only for successful dispatch runs of the build workflow', async () => {
    const job = {id: 123, path: '.github/workflows/build-sample.yml', head_branch: 'main', event: 'workflow_dispatch',
        status: 'completed', conclusion: 'success'};
    const build = createBuildHandler({settings, fetcher: async () => Response.json(job)});
    const request = () => new Request(url + '?id=123', {headers});
    assert.match((await (await build(request())).json()).artifacts, /123#artifacts$/);
    job.conclusion = 'failure';
    assert.equal((await (await build(request())).json()).artifacts, null);
    job.path = '.github/workflows/android.yml';
    assert.equal((await build(request())).status, 404);
});

test('forwards opaque Actions credentials without storing them', async () => {
    const token = 'ghs_header.' + 'payload'.repeat(60) + '.signature';
    const build = createBuildHandler({
        settings: {ARCADE_API_KEY: 'test-secret'},
        fetcher: async (_, options) => {
            assert.equal(options.headers.authorization, 'Bearer ' + token);
            return Response.json({workflow_run_id: 321});
        }
    });
    assert.equal((await build(post(sample))).status, 401);
    for (const invalid of ['a b', 'x'.repeat(4097)])
        assert.equal((await build(post(sample, {...headers, 'x-arcade-actions-token': invalid}))).status, 401);
    const result = await build(post(sample, {...headers, 'x-arcade-actions-token': token}));
    assert.equal(result.status, 202);
    assert.equal((await result.json()).id, 321);
});
