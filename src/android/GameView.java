// SPDX-License-Identifier: MPL-2.0
package org.crisp.arcade;

import android.graphics.*;
import android.util.SparseIntArray;
import android.view.*;

final class GameView extends View {
    private final GameActivity owner;
    private final Bitmap screen = Bitmap.createBitmap(160, 120, Bitmap.Config.ARGB_8888);
    private final Paint paint = new Paint();
    private final RectF stage = new RectF();
    private final RectF[] controls = new RectF[9];
    private final SparseIntArray held = new SparseIntArray();
    private static final String[] LABEL = {"", "←", "↑", "→", "↓", "A", "B", "Menu", "Restart"};
    private String status = "Loading…";

    GameView(GameActivity owner) {
        super(owner);
        this.owner = owner;
        for (int i = 1; i < controls.length; i++) controls[i] = new RectF();
        setFocusableInTouchMode(true);
        requestFocus();
        setKeepScreenOn(true);
        paint.setTextAlign(Paint.Align.CENTER);
        paint.setTypeface(Typeface.DEFAULT_BOLD);
    }

    void clear() {
        screen.eraseColor(Color.BLACK);
        error("Loading…");
    }

    void error(String message) {
        status = message;
        invalidate();
    }

    void display(int[] argb) {
        screen.setPixels(argb, 0, 160, 0, 0, 160, 120);
        status = null;
        invalidate();
    }

    private void pad(int id, float x, float y, float side) {
        float r = side * .46f;
        controls[id].set(x - r, y - r, x + r, y + r);
    }

    @Override protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        float w = getWidth() - getPaddingLeft() - getPaddingRight();
        float h = getHeight() - getPaddingTop() - getPaddingBottom();
        if (w <= 0 || h <= 0) return;
        canvas.translate(getPaddingLeft(), getPaddingTop());
        boolean wide = w > 1.4f * h;
        float unit = Math.min(64 * getResources().getDisplayMetrics().density, Math.min(w / 7, h / 4));
        float width = wide ? Math.min(w - 5.2f * unit, h * 4 / 3) : Math.min(w, (h - 3.2f * unit) * 4 / 3);
        float top = wide ? (h - .75f * width) / 2 : (h - 3.2f * unit - .75f * width) / 2;
        float left = wide ? (w + unit - width) / 2 : (w - width) / 2;
        stage.set(left, top, left + width, top + .75f * width);
        paint.setAntiAlias(false);
        paint.setFilterBitmap(false);
        canvas.drawBitmap(screen, null, stage, paint);
        paint.setAntiAlias(true);
        if (status != null) {
            paint.setColor(Color.WHITE);
            paint.setTextSize(Math.min(unit * .30f, width / 22));
            canvas.drawText(status, stage.centerX(), stage.centerY(), paint);
        }
        float y = wide ? h * .54f : stage.bottom + 1.65f * unit;
        float x = 1.55f * unit;
        pad(1, x - unit, y, unit);
        pad(2, x, y - unit, unit);
        pad(3, x + unit, y, unit);
        pad(4, x, y + unit, unit);
        pad(5, w - .57f * unit, y - .28f * unit, unit);
        pad(6, w - 1.56f * unit, y + .28f * unit, unit);
        pad(7, wide ? w - unit : w / 2 + unit * .35f, y - 1.26f * unit, unit);
        pad(8, wide ? w - unit : w / 2 + unit * .35f, y + 1.26f * unit, unit);
        for (int i = 1; i < controls.length; i++) {
            RectF rect = controls[i];
            boolean active = held.indexOfValue(i) >= 0;
            paint.setColor(active ? Color.WHITE : i == 5 ? 0xffff879d : i == 6 ? 0xffffba68 : 0xff2a3550);
            canvas.drawRoundRect(rect, unit * .21f, unit * .21f, paint);
            paint.setColor(active || i == 5 || i == 6 ? 0xff101523 : Color.WHITE);
            paint.setTextSize(unit * (i > 6 ? .19f : .45f));
            canvas.drawText(LABEL[i], rect.centerX(), rect.centerY() - (paint.ascent() + paint.descent()) / 2, paint);
        }
    }

    private void setButton(int source, int id) {
        int old = held.get(source);
        if (old == id) return;
        held.delete(source);
        if (old > 0 && old < 8 && held.indexOfValue(old) < 0) owner.edge(old, false);
        if (id > 0) {
            if (id < 8 && held.indexOfValue(id) < 0) owner.edge(id, true);
            held.put(source, id);
        }
        invalidate();
    }

    void release() {
        while (held.size() > 0) setButton(held.keyAt(0), 0);
    }

    @Override public boolean onTouchEvent(MotionEvent event) {
        int action = event.getActionMasked();
        if (action == MotionEvent.ACTION_CANCEL) { release(); return true; }
        for (int i = 0; i < event.getPointerCount(); i++) {
            int key = event.getPointerId(i);
            boolean up = i == event.getActionIndex() &&
                (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_POINTER_UP);
            int hit = 0;
            for (int j = 1; j < controls.length; j++) {
                if (controls[j].contains(event.getX(i) - getPaddingLeft(), event.getY(i) - getPaddingTop())) hit = j;
            }
            if (up && hit == 8 && held.get(key) == 8) { owner.restart(); return true; }
            setButton(key, up ? 0 : hit);
        }
        return true;
    }

    @Override public boolean dispatchKeyEvent(KeyEvent event) {
        int id;
        switch (event.getKeyCode()) {
        case KeyEvent.KEYCODE_DPAD_LEFT: case KeyEvent.KEYCODE_A: id = 1; break;
        case KeyEvent.KEYCODE_DPAD_UP: case KeyEvent.KEYCODE_W: id = 2; break;
        case KeyEvent.KEYCODE_DPAD_RIGHT: case KeyEvent.KEYCODE_D: id = 3; break;
        case KeyEvent.KEYCODE_DPAD_DOWN: case KeyEvent.KEYCODE_S: id = 4; break;
        case KeyEvent.KEYCODE_BUTTON_A: case KeyEvent.KEYCODE_Z: case KeyEvent.KEYCODE_SPACE: id = 5; break;
        case KeyEvent.KEYCODE_BUTTON_B: case KeyEvent.KEYCODE_X: case KeyEvent.KEYCODE_ENTER: id = 6; break;
        case KeyEvent.KEYCODE_BUTTON_START: case KeyEvent.KEYCODE_GRAVE: id = 7; break;
        default: return super.dispatchKeyEvent(event);
        }
        setButton(-event.getKeyCode(), event.getAction() == KeyEvent.ACTION_DOWN ? id : 0);
        return true;
    }
}
