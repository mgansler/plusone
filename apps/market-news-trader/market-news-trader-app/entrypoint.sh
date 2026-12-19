#!/usr/bin/env sh
set -eu

yarn install --immutable
yarn prisma migrate deploy --config ./prisma.config.ts
exec node ./main.js
