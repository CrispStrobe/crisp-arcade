#!/usr/bin/env bash
# SPDX-License-Identifier: MPL-2.0
# Run from the repository root with a Linux JDK and Clang.
set -eu
d=$(mktemp -d)
trap 'rm -rf "$d"' EXIT
node --input-type=module -e '
    import {nativeProject} from "./src/index.mjs";
    import {writeFile} from "node:fs/promises";
    await writeFile(process.argv[1], (await nativeProject("test/check.ts")).c);
' "$d/game.c"
inc=${JAVA_HOME:-$(dirname "$(dirname "$(readlink -f "$(command -v java)")")")}/include
if ! test -f "$inc/jni.h"; then
    cp "$ANDROID_NDK_HOME/toolchains/llvm/prebuilt/linux-x86_64/sysroot/usr/include/jni.h" "$d"
    inc=$d
fi
clang -std=c11 -O0 -fPIC -shared -DARCADE_ISOLATED -I"$inc" -I"$inc/linux" -Isrc/compiled \
    src/compiled/{core,images,input,media}.c src/android/host.c "$d/game.c" -lm -o "$d/libgame.so"
java -m jdk.compiler/com.sun.tools.javac.Main -d "$d" src/android/Core.java test/Bridge.java
cd "$d"
java -Djava.library.path=. org.crisp.arcade.Bridge
java -Djava.library.path=. org.crisp.arcade.Bridge restored
