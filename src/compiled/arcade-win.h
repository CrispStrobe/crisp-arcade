// SPDX-License-Identifier: MPL-2.0
#ifndef ARCADE_WINDOWS_H
#define ARCADE_WINDOWS_H

#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <stdio.h>
#include <stdlib.h>

// SDL paths and Node-generated arguments are UTF-8. Use the wide Windows APIs.
static inline wchar_t *arcade_wide(const char *text) {
    const int size = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, text, -1, NULL, 0);
    if (!size) return NULL;
    wchar_t *out = malloc((size_t)size * sizeof(*out));
    if (out && !MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, text, -1, out, size)) {
        free(out);
        return NULL;
    }
    return out;
}

static inline FILE *arcade_fopen(const char *file, const wchar_t *mode) {
    wchar_t *path = arcade_wide(file);
    FILE *stream = path ? _wfopen(path, mode) : NULL;
    free(path);
    return stream;
}
#endif
