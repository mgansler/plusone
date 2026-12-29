#!/usr/bin/env sh
set -eu

yarn install --immutable
node --experimental-strip-types ./tools/prisma/startup-upgrade.ts stgtrails
exec node ./main.js
