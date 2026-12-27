// SPDX-License-Identifier: MPL-2.0
package org.crisp.arcade;

import android.app.Activity;
import android.content.*;
import android.graphics.Color;
import android.media.*;
import android.os.*;
import android.util.Base64;
import android.view.*;
import android.widget.Toast;
import java.util.UUID;

public final class GameActivity extends Activity {
    private GameView view;
    private SharedPreferences storage;
    private Session session;
    private boolean foreground;
    private AudioTrack audio;
    private AudioFocusRequest focus;
    private long written;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        storage = getSharedPreferences("arcade", MODE_PRIVATE);
        view = new GameView(this);
        view.setBackgroundColor(Color.rgb(16, 21, 35));
        view.setOnApplyWindowInsetsListener((v, insets) -> {
            v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets;
        });
        setContentView(view);
    }

    @Override protected void onResume() {
        super.onResume();
        foreground = true;
        startAudio();
        if (session == null) restart();
        else {
            session.send(GameService.PAUSE, 0, 0);
            session.schedule();
        }
    }

    @Override protected void onPause() {
        foreground = false;
        view.release();
        if (session != null) {
            view.removeCallbacks(session);
            session.scheduled = false;
            session.send(GameService.PAUSE, 1, 0);
        }
        stopAudio();
        super.onPause();
    }

    @Override protected void onDestroy() {
        closeSession();
        super.onDestroy();
    }

    private void closeSession() {
        Session previous = session;
        session = null;
        if (previous != null) {
            view.removeCallbacks(previous);
            if (previous.bound) unbindService(previous);
        }
    }

    void restart() {
        closeSession();
        view.release();
        view.clear();
        if (audio != null) {
            audio.pause();
            audio.flush();
            written = 0;
            audio.play();
        }
        if (!foreground) return;
        session = new Session();
        String id = "game" + UUID.randomUUID().toString().replace("-", "");
        session.bound = bindIsolatedService(new Intent(this, GameService.class), BIND_AUTO_CREATE,
            id, getMainExecutor(), session);
        if (!session.bound) fail("Cannot start game");
    }

    private void fail(String message) {
        closeSession();
        view.error(message);
    }

    void edge(int id, boolean down) {
        if (session != null) session.send(GameService.EDGE, id, down ? 1 : 0);
    }

    private final class Session implements ServiceConnection, Runnable {
        private Messenger game;
        private final Messenger replies = new Messenger(new Handler(Looper.getMainLooper(), this::receive));
        private boolean bound, pending, scheduled;

        @Override public void onServiceConnected(ComponentName name, IBinder binder) {
            if (this != session) return;
            game = new Messenger(binder);
            send(GameService.BEGIN, 0, 0);
            if (!foreground) send(GameService.PAUSE, 1, 0);
            schedule();
        }

        @Override public void onServiceDisconnected(ComponentName name) {
            if (this == session) fail("Game stopped. Tap Restart.");
        }

        void send(int what, int arg1, int arg2) {
            if (game == null || this != session) return;
            Message request = Message.obtain(null, what, arg1, arg2);
            request.replyTo = replies;
            if (what == GameService.BEGIN) {
                String saved = storage.getString("settings", null);
                if (saved != null) request.getData().putByteArray("save", Base64.decode(saved, Base64.NO_WRAP));
            }
            try {
                game.send(request);
            } catch (RemoteException disconnected) {
                onServiceDisconnected(null);
            }
        }

        void schedule() {
            if (foreground && game != null && !pending && !scheduled && this == session) {
                scheduled = true;
                view.postOnAnimation(this);
            }
        }

        @Override public void run() {
            scheduled = false;
            if (this != session || !foreground) return;
            pending = true;
            int blocks = 0;
            if (audio != null && audio.getPlayState() == AudioTrack.PLAYSTATE_PLAYING) {
                long queued = written - Integer.toUnsignedLong(audio.getPlaybackHeadPosition());
                blocks = (int)Math.max(0, Math.min(5, (2205 - queued + 440) / 441));
            }
            send(GameService.STEP, blocks, 0);
        }

        private boolean receive(Message msg) {
            if (this != session) return true;
            Bundle data = msg.getData();
            byte[] save = data.getByteArray("save");
            if (save != null) {
                storage.edit().putString("settings", Base64.encodeToString(save, Base64.NO_WRAP)).apply();
            }
            if (msg.what != GameService.STEP) return true;
            pending = false;
            if (msg.arg1 == 2) restart();
            else if (msg.arg1 < 0) fail("This game needs a different screen size");
            else {
                if (msg.arg1 == 1) view.display(data.getIntArray("pixels"));
                short[] samples = data.getShortArray("pcm");
                if (audio != null && samples != null && foreground) {
                    written += Math.max(0, audio.write(samples, 0, samples.length, AudioTrack.WRITE_NON_BLOCKING));
                }
                schedule();
            }
            return true;
        }
    }

    private void startAudio() {
        AudioAttributes attrs = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).build();
        AudioManager manager = getSystemService(AudioManager.class);
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(attrs)
            .setOnAudioFocusChangeListener(change -> {
                if (audio == null) return;
                if (change == AudioManager.AUDIOFOCUS_GAIN && foreground) audio.play();
                else audio.pause();
            }).build();
        if (manager.requestAudioFocus(focus) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) return;
        try {
            AudioFormat format = new AudioFormat.Builder().setSampleRate(44100)
                .setChannelMask(AudioFormat.CHANNEL_OUT_MONO).setEncoding(AudioFormat.ENCODING_PCM_16BIT).build();
            audio = new AudioTrack.Builder().setAudioAttributes(attrs).setAudioFormat(format)
                .setBufferSizeInBytes(Math.max(8820, AudioTrack.getMinBufferSize(44100,
                    AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT))).build();
            written = 0;
            audio.play();
        } catch (UnsupportedOperationException | IllegalStateException unavailable) {
            stopAudio();
            Toast.makeText(this, "Audio unavailable", Toast.LENGTH_SHORT).show();
        }
    }

    private void stopAudio() {
        if (audio != null) audio.release();
        audio = null;
        if (focus != null) getSystemService(AudioManager.class).abandonAudioFocusRequest(focus);
        focus = null;
    }
}
