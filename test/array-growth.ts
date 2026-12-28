// SPDX-License-Identifier: MPL-2.0
const whole: string[] = []
for (let index = 0; index < 64; index++) whole.push("item " + index)
const short: string[] = []
short.push("left " + whole[1])
short.push("right " + whole[3])

for (let index = 0; index < 2000; index++) {
    // Drop both empty or short arrays and arrays that grew out of their initial storage.
    const scratch: string[] = []
    for (let item = 0; item < index % 12; item++) scratch.push("temporary " + index + " " + item)
}

for (let index = 0; index < whole.length; index++) {
    if (whole[index] !== "item " + index) control.panic(101)
}
if (whole.length !== 64 || short.length !== 2 ||
    short[0] !== "left item 1" || short[1] !== "right item 3") control.panic(102)
scene.setBackgroundColor(7)
