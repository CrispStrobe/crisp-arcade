// SPDX-License-Identifier: MPL-2.0
// Walk near a beacon and light it with the matching button.
namespace SpriteKind {
    export const Amber = SpriteKind.create()
    export const Blue = SpriteKind.create()
    export const Pulse = SpriteKind.create()
}

const floor = image.create(160, 120)
floor.fill(15)
for (let y = 18; y < 102; y += 8) {
    for (let x = 4; x < 160; x += 8) {
        floor.setPixel(x, y, 13)
    }
}
floor.fillRect(0, 0, 160, 14, 12)
floor.print("LIGHT ALL SIX BEACONS", 17, 4, 1)
floor.fillRect(0, 104, 160, 16, 12)
floor.print("A: AMBER", 8, 109, 4)
floor.print("B: BLUE", 105, 109, 9)
scene.setBackgroundImage(floor)

const rover = sprites.create(img`
    ...111...
    ..11111..
    .1111111.
    .1199911.
    .1199911.
    ..11111..
    ..1...1..
`, SpriteKind.Player)
rover.setPosition(80, 57)
rover.setStayInScreen(true)
rover.z = 2
controller.moveSprite(rover, 72, 72)

function beacon(x: number, y: number, kind: number, color: number) {
    const unlit = image.create(9, 9)
    unlit.drawCircle(4, 4, 4, color)
    unlit.setPixel(4, 4, color)
    const lamp = sprites.create(unlit, kind)
    lamp.setPosition(x, y)
}

beacon(66, 57, SpriteKind.Amber, 4)
beacon(94, 57, SpriteKind.Blue, 9)
beacon(23, 30, SpriteKind.Blue, 9)
beacon(133, 34, SpriteKind.Amber, 4)
beacon(39, 88, SpriteKind.Amber, 4)
beacon(122, 85, SpriteKind.Blue, 9)

let lit = 0
function sendPulse(kind: number, color: number) {
    const ring = image.create(41, 41)
    ring.drawCircle(20, 20, 20, color)
    const pulse = sprites.create(ring, SpriteKind.Pulse)
    pulse.setPosition(rover.x, rover.y)
    pulse.lifespan = 220
    for (const lamp of sprites.allOfKind(kind)) {
        const dx = lamp.x - rover.x
        const dy = lamp.y - rover.y
        if (dx * dx + dy * dy <= 400) {
            lamp.setKind(SpriteKind.Food)
            lamp.image.fillCircle(4, 4, 4, color)
            lamp.image.setPixel(4, 4, 1)
            lit += 1
        }
    }
    floor.fillRect(65, 106, 30, 12, 12)
    floor.print(lit + "/6", 71, 109, 1)
    if (lit === 6) {
        floor.fillRect(0, 0, 160, 14, 12)
        floor.print("ALL BEACONS ONLINE!", 23, 4, 7)
    }
}

controller.A.onEvent(ControllerButtonEvent.Pressed, function () {
    sendPulse(SpriteKind.Amber, 4)
})
controller.B.onEvent(ControllerButtonEvent.Pressed, function () {
    sendPulse(SpriteKind.Blue, 9)
})
