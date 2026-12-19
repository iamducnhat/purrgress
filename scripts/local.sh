#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export NEXT_TELEMETRY_DISABLED=1
if [ ! -x node_modules/.bin/next ]; then
  npm ci --ignore-scripts
fi
if [ "$(uname -s)" = Darwin ]; then
  sh scripts/prepare-apple.sh || printf '%s\n' 'Chưa bật được AI trên máy. Các cách tạo dự án khác vẫn dùng được.'
fi
npm run build
exec npm run preview
