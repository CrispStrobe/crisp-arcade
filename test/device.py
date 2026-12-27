# SPDX-License-Identifier: MPL-2.0
"""Exercise real APKs on the disposable portrait emulator used by Android CI."""
import io
import subprocess
import time
from PIL import Image


def adb(*args):
    return subprocess.check_output(["adb", *args], timeout=30)


def start(app):
    result = adb("shell", "am", "start", "-W", "-a", "android.intent.action.MAIN",
                 "-c", "android.intent.category.LAUNCHER", "-f", "0x10200000",
                 "-n", app + "/org.crisp.arcade.GameActivity")
    print(result.decode(), flush=True)


def screen():
    with Image.open(io.BytesIO(adb("exec-out", "screencap", "-p"))) as image:
        return image.convert("RGB")


def wait(label, check, timeout=20):
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        image = screen()
        result = check(image)
        if result:
            print(label, result, flush=True)
            return result
        time.sleep(.15)
    raise RuntimeError(f"{label} timed out. Most frequent colors: "
                       f"{sorted(image.getcolors(1 << 24) or [], reverse=True)[:8]}")


def color(expected, timeout=20):
    def matches(image):
        w, h = image.size
        return all(image.getpixel((x, h // 3)) == expected for x in (w // 3, 2 * w // 3))
    wait(str(expected), matches, timeout)


def locate(image, rgb):
    # Find the centroid from actual game or button pixels, independent of insets.
    points = [(x, y) for y in range(0, image.height, 2) for x in range(0, image.width, 2)
              if image.getpixel((x, y)) == rgb]
    if points:
        return tuple(str(sum(axis) // len(points)) for axis in zip(*points))


def hold(point):
    return subprocess.Popen(["adb", "shell", "input", "swipe", *point, *point, "4500"])


check = "org.crisp.arcade.check"
ferry = "org.crisp.arcade.starferry"
white = (255, 255, 255)
start(check)
color(white)
a = wait("A", lambda image: locate(image, (255, 135, 157)))
b = wait("B", lambda image: locate(image, (255, 186, 104)))
with hold(a) as touch:
    color((120, 220, 82), 4)
    if touch.wait(timeout=8):
        raise RuntimeError("touch failed")
color(white)
adb("shell", "input", "keyevent", "KEYCODE_HOME")
time.sleep(1)
start(check)
color(white)
adb("shell", "input", "tap", *b)
color((255, 33, 33))
time.sleep(1)
adb("shell", "am", "force-stop", check)
start(check)
color((255, 147, 196))
adb("shell", "am", "force-stop", check)


def ship(image):
    position = locate(image, (135, 242, 255))
    if position:
        return int(position[0])


start(ferry)
initial = wait("Ferry at", ship)
# Portrait layout puts the right arrow at 2.55 units, level with
# the midpoint of A and B. The distance between A and B is .99 units.
right = (str(round(2.55 * (int(a[0]) - int(b[0])) / .99)), str((int(a[1]) + int(b[1])) // 2))
with hold(right) as touch:
    wait("Ferry moved", lambda image: (ship(image) or 0) > initial + 25, 4)
    if touch.wait(timeout=8):
        raise RuntimeError("direction failed")
adb("shell", "am", "force-stop", ferry)
