// SPDX-License-Identifier: MPL-2.0
package org.crisp.arcade;

import java.nio.file.*;

public final class Bridge {
    private static final int[] pixels = new int[160 * 120];
    private static final Path save = Paths.get("save.bin");
    private static int peak;

    private static void waitFor(int color) throws Exception {
        long start = System.nanoTime();
        while (System.nanoTime() - start < 3000000000L) {
            int status = Core.tick(pixels);
            byte[] changes = Core.snapshot();
            if (changes != null) Files.write(save, changes);
            short[] samples = new short[441];
            Core.render(samples);
            for (short sample : samples) peak = Math.max(peak, Math.abs((int)sample));
            if (color == 0 ? status == 2 : status == 1 && pixels[0] == color) return;
            Thread.sleep(10);
        }
        throw new AssertionError("Expected " + Integer.toHexString(color) + ", got " + Integer.toHexString(pixels[0]));
    }

    public static void main(String[] args) throws Exception {
        boolean second = args.length != 0;
        Core.begin(second ? Files.readAllBytes(save) : null, 123);
        waitFor(second ? 0xffff2121 : 0xffffffff);
        if (!second) {
            Core.pause(true);
            Thread.sleep(50);
            Core.pause(false);
            Core.edge(1, true);
            waitFor(0xff003fad);
            Core.edge(5, true);
            waitFor(0xff78dc52);
            Core.edge(5, false);
            waitFor(0xff003fad);
            Core.edge(1, false);
            waitFor(0xffffffff);
            if (peak == 0) throw new AssertionError("No audio");
            Core.edge(6, true);
            waitFor(0);
            System.out.println("Reset requested, PCM peak " + peak);
        } else System.out.println("Restored settings in a new JVM");
    }
}
