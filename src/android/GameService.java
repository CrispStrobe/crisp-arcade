// SPDX-License-Identifier: MPL-2.0
package org.crisp.arcade;

import android.app.Service;
import android.content.Intent;
import android.os.*;

// A bound, isolated process owns the game's globals. No permissions or filesystem access.
public final class GameService extends Service {
    static final int BEGIN = 1, EDGE = 2, STEP = 3, PAUSE = 4;
    private final int[] pixels = new int[160 * 120];
    private HandlerThread thread;

    @Override public IBinder onBind(Intent intent) {
        thread = new HandlerThread("Arcade");
        thread.start();
        return new Messenger(new Handler(thread.getLooper(), this::handle)).getBinder();
    }

    private boolean handle(Message msg) {
        Bundle output = new Bundle();
        int status = 0;
        switch (msg.what) {
        case BEGIN:
            Core.begin(msg.getData().getByteArray("save"), (int)System.nanoTime());
            break;
        case EDGE:
            Core.edge(msg.arg1, msg.arg2 != 0);
            break;
        case PAUSE:
            Core.pause(msg.arg1 != 0);
            break;
        case STEP:
            status = Core.tick(pixels);
            if (status == 1) output.putIntArray("pixels", pixels);
            if (msg.arg1 > 0 && msg.arg1 <= 5 && status < 2) {
                short[] pcm = new short[441 * msg.arg1];
                Core.render(pcm);
                output.putShortArray("pcm", pcm);
            }
            break;
        default:
            return false;
        }
        byte[] save = Core.snapshot();
        if (save == null && msg.what != STEP) return true;
        if (save != null) output.putByteArray("save", save);
        Message reply = Message.obtain(null, msg.what, status, 0);
        reply.setData(output);
        try {
            msg.replyTo.send(reply);
        } catch (RemoteException disconnected) {
            thread.quit();
        }
        return true;
    }

    @Override public void onDestroy() {
        if (thread != null) thread.quit();
        super.onDestroy();
    }
}
