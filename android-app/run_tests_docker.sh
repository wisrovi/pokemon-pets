#!/usr/bin/env bash
set -euo pipefail

# Runs Gradle unit tests and builds the debug APK inside an isolated Android SDK Docker container.
IMAGE="${ANDROID_DOCKER_IMAGE:-ghcr.io/cirruslabs/android-sdk:34}"
APP_DIR="$(cd "$(dirname "$0")" && pwd)"

docker run --rm \
  -v "$APP_DIR:/workspace" \
  -w /workspace \
  "$IMAGE" \
  bash -lc '
    set -euo pipefail
    if [ ! -f gradlew ]; then
      curl -sL https://services.gradle.org/distributions/gradle-8.7-bin.zip -o /tmp/gradle.zip
      unzip -q /tmp/gradle.zip -d /tmp/gradle-dist
      /tmp/gradle-dist/gradle-8.7/bin/gradle wrapper --gradle-version 8.7
      rm -rf /tmp/gradle.zip /tmp/gradle-dist
    fi
    chmod +x gradlew
    ./gradlew testDebugUnitTest assembleDebug --no-daemon
  '
