// SPDX-License-Identifier: MPL-2.0
package org.crisp.arcade;

final class Core {
    static { System.loadLibrary("game"); }

    static native void begin(byte[] storage, int seed);
    static native void pause(boolean paused);
    static native void edge(int id, boolean down);
    static native int tick(int[] pixels);
    static native byte[] snapshot();
    static native void render(short[] samples);
}
