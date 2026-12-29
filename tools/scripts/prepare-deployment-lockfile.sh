#!/usr/bin/env sh
set -e

# Completes the pruned lockfile that Nx' `generatePackageJson` produces for the
# deployment output. Nx' Yarn Berry lockfile pruning drops some legitimate
# transitive dependencies (e.g. axios -> form-data), which makes a
# `yarn install --immutable` inside the container fail. Running
# `yarn install --mode=update-lockfile` re-resolves the full dependency graph and
# rewrites the lockfile without creating node_modules.
#
# It does fetch every package whose checksum the pruned lockfile lacks, to add
# the checksum. Since Prisma 8 these include the native bindings the Prisma CLI
# depends on (rolldown, esbuild, ...), about 50 MB per application. Yarn reads
# .yarnrc.yml from the parent directories too, so the workspace's
# `enableGlobalCache: false` would put them into `<output>/.yarn/cache`: into the
# CI artifact and the Docker image, where nothing uses them. The output's own
# .yarnrc.yml therefore enables the global cache, and the script removes the
# output's .yarn directory afterwards.
#
# The .yarnrc.yml is also the one the container relies on (node-modules linker,
# build scripts).

OUTPUT_DIR="$1"

if [ -z "$OUTPUT_DIR" ]; then
  echo "Usage: $0 <output-dir>" >&2
  exit 1
fi

printf 'nodeLinker: node-modules\nenableScripts: true\nenableGlobalCache: true\n' > "$OUTPUT_DIR/.yarnrc.yml"

cd "$OUTPUT_DIR"
if command -v corepack >/dev/null 2>&1; then
  corepack yarn install --mode=update-lockfile
else
  yarn install --mode=update-lockfile
fi

rm -rf .yarn
