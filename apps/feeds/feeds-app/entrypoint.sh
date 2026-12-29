#!/usr/bin/env sh
set -eu

yarn install --immutable
node --experimental-strip-types ./tools/prisma/startup-upgrade.ts feeds
exec node ./main.js
