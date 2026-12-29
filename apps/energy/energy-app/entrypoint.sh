#!/usr/bin/env sh
set -eu

yarn install --immutable
node --experimental-strip-types ./tools/prisma/startup-upgrade.ts energy
exec node ./main.js