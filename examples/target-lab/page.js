// SPDX-License-Identifier: MPL-2.0
const form = document.querySelector('form');
const board = document.querySelector('#board');
const base = document.querySelector('#base');
const button = form.querySelector('button');
const status = document.querySelector('#status');
const download = document.querySelector('#download');
let url;
try {
    const response = await fetch('boards.json');
    if (!response.ok) throw new Error('Could not load the board list.');
    const boards = await response.json();
    for (const [variant, details] of Object.entries(boards)) {
        board.add(new Option(details.label + " (." + details.format + ")", variant));
    }
    const showFilename = () => {
        document.querySelector('#filename').textContent = boards[board.value].base + '.hex';
        base.value = '';
        status.textContent = '';
        download.hidden = true;
    };
    board.addEventListener('change', showFilename);
    showFilename();
    button.disabled = false;
} catch (error) {
    status.textContent = error.message;
}

form.addEventListener('submit', async event => {
    event.preventDefault();
    const file = base.files[0];
    const variant = board.value;
    if (url) URL.revokeObjectURL(url);
    download.hidden = true;
    if (!file || file.size > 4 * 1024 * 1024) {
        status.textContent = 'Choose a firmware base smaller than 4 MiB.';
        return;
    }
    status.textContent = 'Compiling…';
    for (const control of [button, board, base]) control.disabled = true;
    let worker;
    try {
        const hex = await file.text();
        worker = new Worker('worker.js');
        const {bytes, format, error} = await new Promise((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error('Compilation timed out.')), 45000);
            worker.onmessage = event => {
                clearTimeout(timeout);
                resolve(event.data);
            };
            worker.onerror = event => {
                clearTimeout(timeout);
                reject(new Error(event.message || 'Compiler worker failed.'));
            };
            worker.postMessage({variant, hex});
        });
        if (error) throw new Error(error);
        const blob = new Blob([bytes], {type: 'application/octet-stream'});
        url = URL.createObjectURL(blob);
        download.href = url;
        download.download = 'beacon-shift-' + variant + '.' + format;
        download.hidden = false;
        status.textContent = 'Built ' + bytes.length.toLocaleString() + ' bytes.';
    } catch (error) {
        status.textContent = error.message;
    } finally {
        worker?.terminate();
        for (const control of [button, board, base]) control.disabled = false;
    }
});
