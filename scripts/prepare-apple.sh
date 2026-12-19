#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
if [ "$(uname -s)" != Darwin ] || ! command -v xcrun >/dev/null; then
  echo "AI trên máy cần macOS 26 trở lên và Xcode. Vẫn có thể nhập JSON hoặc tự tạo dự án."
  exit 0
fi
umask 077
mkdir -p .local
sdk="$(xcrun --show-sdk-path)"
xcrun swiftc -parse-as-library -target "$(uname -m)-apple-macosx26.0" -sdk "$sdk" -O platform/apple/Planner.swift -o .local/planner.apple.tmp
mv .local/planner.apple.tmp .local/planner.apple
.local/planner.apple --status
printf '\n'
