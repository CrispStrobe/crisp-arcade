// SPDX-License-Identifier: MPL-2.0
const form = document.querySelector('#build');
const sample = document.querySelector('#sample');
const target = document.querySelector('#target');
const key = document.querySelector('#key');
const token = document.querySelector('#token');
const submit = document.querySelector('#submit');
const status = document.querySelector('#result');
const refresh = document.querySelector('#refresh');
const run = document.querySelector('#run');
const endpoint = '/api/builds';
const labels = {
    'beacon-shift': 'Beacon Shift', 'star-ferry': 'Star Ferry',
    linux: 'Linux x64', web: 'WebAssembly', android: 'Android APK',
    macos: 'macOS ARM64', windows: 'Windows x64',
    'ios-simulator': 'iOS simulator', 'ios-device': 'iOS device (unsigned)'
};
let job;

async function request(path, options) {
    const response = await fetch(path, {redirect: 'error', ...options});
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Build service request failed.');
    return result;
}

function credentials() {
    return {
        authorization: 'Bearer ' + key.value.trim(),
        ...(token.required && {'x-arcade-actions-token': token.value.trim()})
    };
}

async function checkStatus() {
    const submitting = submit.disabled;
    submit.disabled = true;
    refresh.disabled = true;
    try {
        const state = await request(endpoint + '?id=' + job, {headers: credentials()});
        status.textContent = 'Build ' + job + ' · ' + (state.conclusion || state.status);
        if (state.status === 'completed') {
            refresh.hidden = true;
            if (state.conclusion === 'success') {
                run.href += '#artifacts';
                run.textContent = 'Download build on GitHub';
            }
        }
    } catch (error) {
        status.textContent = error.message;
    } finally {
        refresh.disabled = false;
        submit.disabled = submitting;
    }
}

form.addEventListener('submit', async event => {
    event.preventDefault();
    submit.disabled = true;
    refresh.hidden = true;
    refresh.disabled = true;
    run.hidden = true;
    status.textContent = 'Submitting build…';
    try {
        const result = await request(endpoint, {
            method: 'POST',
            headers: {...credentials(), 'content-type': 'application/json'},
            body: JSON.stringify({sample: sample.value, target: target.value})
        });
        job = result.id;
        run.href = 'https://github.com/CrispStrobe/crisp-arcade/actions/runs/' + job;
        run.textContent = 'Open GitHub Actions run';
        run.hidden = false;
        refresh.hidden = false;
        status.textContent = 'Build ' + job + ' submitted.';
        await checkStatus();
    } catch (error) {
        status.textContent = error.message;
    } finally {
        submit.disabled = false;
    }
});

refresh.addEventListener('click', checkStatus);
window.addEventListener('pagehide', () => { key.value = ''; token.value = ''; });

try {
    const catalog = await request(endpoint);
    for (const id of catalog.samples) sample.add(new Option(labels[id] ?? id, id));
    for (const id of catalog.targets) target.add(new Option(labels[id] ?? id, id));
    document.querySelector('#credential').hidden = !catalog.needsActionsCredential;
    token.required = catalog.needsActionsCredential;
    form.hidden = !catalog.submissions;
    submit.disabled = !catalog.submissions;
    status.textContent = catalog.submissions ? '' : 'Build submissions are unavailable.';
} catch (error) {
    status.textContent = error.message;
}
