// SPDX-License-Identifier: MPL-2.0
(async () => {
    const capture = window.webkit.messageHandlers.arcadeSmoke;
    const wait = async color => {
        for (let i = 0; i < 250; i++) {
            const {data} = document.querySelector('canvas').getContext('2d').getImageData(80, 60, 1, 1);
            if (((data[0] << 16) | (data[1] << 8) | data[2]) === color) return;
            await new Promise(resolve => setTimeout(resolve, 40));
        }
        throw new Error('Expected ' + color.toString(16) + ', status ' + document.querySelector('#status').textContent);
    };
    const key = (name, type) => document.dispatchEvent(new KeyboardEvent(type, {key: name, code: 'Key' + name.toUpperCase(), keyCode: name.toUpperCase().charCodeAt(0), bubbles: true}));
    try {
        document.querySelector('#start').click();
        await wait(0xffffff);
        key('z', 'keydown');
        await wait(0x78dc52);
        key('z', 'keyup');
        await wait(0xffffff);
        key('x', 'keydown');
        key('x', 'keyup');
        await wait(0xff2121);
        capture.postMessage('passed input and reset');
    } catch (error) {
        capture.postMessage('failed ' + error.message);
    }
})();
