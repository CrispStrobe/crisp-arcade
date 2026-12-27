// SPDX-License-Identifier: MPL-2.0
#define _POSIX_C_SOURCE 200809L
#include <jni.h>
#include <stdlib.h>
#include <time.h>
#include "core.h"

// One game per isolated service. Only the service handler enters the runtime.
static double suspended, paused_at;

static double monotonic(void) {
    struct timespec time;
    clock_gettime(CLOCK_MONOTONIC, &time);
    return time.tv_sec * 1000.0 + time.tv_nsec / 1e6;
}

static double now(void) { return monotonic() - suspended; }

#define METHOD(type, name) JNIEXPORT type JNICALL Java_org_crisp_arcade_Core_##name

METHOD(void, begin)(JNIEnv *env, jclass type, jbyteArray storage, jint seed) {
    jbyte *data = NULL;
    if (storage && (*env)->GetArrayLength(env, storage)) {
        data = (*env)->GetByteArrayElements(env, storage, NULL);
        if (!data) return;
        media_restore(data, (*env)->GetArrayLength(env, storage));
    }
    rt_clock = now;
    rt_start((uint32_t)seed);
    if (data) (*env)->ReleaseByteArrayElements(env, storage, data, JNI_ABORT);
}

METHOD(void, pause)(JNIEnv *env, jclass type, jboolean paused) {
    if (paused) paused_at = monotonic();
    else suspended += monotonic() - paused_at;
}

METHOD(void, edge)(JNIEnv *env, jclass type, jint id, jboolean down) {
    if (id > 0 && id <= 7 && !rt_reset_requested) rt_button(id, down, 0);
}

METHOD(jint, tick)(JNIEnv *env, jclass type, jintArray pixels) {
    if (!rt_reset_requested) rt_run_until(rt_now());
    if (rt_reset_requested) return 2;
    if (!rt_screen_shown) return 0;
    if (rt_screen_width != 160 || rt_screen_height != 120 ||
        (*env)->GetArrayLength(env, pixels) != 160 * 120) return -1;
    static jint frame[160 * 120];
    for (unsigned i = 0; i < 160 * 120; i++) frame[i] = (jint)(0xff000000u | rt_screen[i]);
    (*env)->SetIntArrayRegion(env, pixels, 0, 160 * 120, frame);
    rt_screen_shown = false;
    return 1;
}

METHOD(jbyteArray, snapshot)(JNIEnv *env, jclass type) {
    char *bytes = NULL;
    const size_t size = media_snapshot(&bytes);
    if (!size) return NULL;
    jbyteArray out = (*env)->NewByteArray(env, size);
    if (out) (*env)->SetByteArrayRegion(env, out, 0, size, (jbyte *)bytes);
    free(bytes);
    return out;
}

METHOD(void, render)(JNIEnv *env, jclass type, jshortArray sound) {
    const jsize count = (*env)->GetArrayLength(env, sound);
    if (count < 1 || count > 2205) return;
    int16_t samples[2205];
    media_render(samples, count);
    (*env)->SetShortArrayRegion(env, sound, 0, count, samples);
}
