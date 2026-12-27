#!/bin/bash
# Role-local Chromium launcher for deterministic Employee manual captures.
# Use with the shared harness:
#   PLAYWRIGHT_CHROMIUM_EXECUTABLE=$PWD/docs/manual/src/roles/employee/capture-chromium.sh \
#     node scripts/manual/capture.mjs --role employee --base-url http://localhost:3000
# --no-zygote avoids a headless child-process stall seen under host CPU load.
# --disable-gpu, --disable-lcd-text, --disable-font-subpixel-positioning,
# --num-raster-threads=1 and --disable-partial-raster keep glyph rasterisation
# and tile compositing pixel-identical across browser launches (without them
# occasional LCD/shading variants and partial-tile antialias differences appear).
exec /opt/chromium/chrome "$@" --no-zygote --disable-gpu --disable-lcd-text --disable-font-subpixel-positioning --num-raster-threads=1 --disable-partial-raster
