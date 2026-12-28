#!/usr/bin/env bash
# SPDX-License-Identifier: MPL-2.0
set -euo pipefail

version=2.32.10
temp="$RUNNER_TEMP"
if [[ "$RUNNER_OS" == Windows ]]; then temp=$(cygpath -au "$temp"); fi
archive="$temp/arcade-sdl.tgz"
release="https://github.com/libsdl-org/SDL/releases/download/release-$version"
case "$RUNNER_OS" in
  macOS)
    curl --fail --silent --show-error --location --output "$archive" "$release/SDL2-$version.tar.gz"
    printf '%s  %s\n' 5f5993c530f084535c65a6879e9b26ad441169b3e25d789d83287040a9ca5165 "$archive" | shasum -a 256 -c
    tar -xzf "$archive" -C "$temp"
    source="$temp/SDL2-$version"
    install="$RUNNER_TEMP/arcade-sdl2"
    cmake -S "$source" -B "$RUNNER_TEMP/sdl-build" "-DCMAKE_INSTALL_PREFIX=$install" -DCMAKE_BUILD_TYPE=Release -DSDL_STATIC=OFF -DSDL_TEST=OFF
    cmake --build "$RUNNER_TEMP/sdl-build" --parallel 2
    cmake --install "$RUNNER_TEMP/sdl-build"
    printf 'CRISP_SDL2_LICENSE=%s\nPKG_CONFIG_PATH=%s\n' "$source/LICENSE.txt" "$install/lib/pkgconfig" >> "$GITHUB_ENV"
    ;;
  Windows)
    curl --fail --silent --show-error --location --output "$archive" "$release/SDL2-devel-$version-mingw.tar.gz"
    printf '%s  %s\n' 83a5d74012311edc3c0d40ea6faecbe57ad692aa033fa5dc273cc937e3938ff2 "$archive" | sha256sum -c
    tar -xzf "$archive" -C "$temp"
    source="$temp/SDL2-$version"
    license=$(cygpath -aw "$source/LICENSE.txt")
    pkgconfig=$(cygpath -aw "$source/x86_64-w64-mingw32/lib/pkgconfig")
    printf 'CRISP_SDL2_LICENSE=%s\nPKG_CONFIG_PATH=%s\nBW_ARCADE_PROBE_CC=gcc\n' "$license" "$pkgconfig" >> "$GITHUB_ENV"
    ;;
  *) exit 2 ;;
esac
