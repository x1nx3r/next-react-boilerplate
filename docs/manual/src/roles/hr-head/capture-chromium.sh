#!/bin/bash
# Role-local Chromium launcher for deterministic HR Head manual captures.
# Use with the shared harness:
#   PLAYWRIGHT_CHROMIUM_EXECUTABLE=$PWD/docs/manual/src/roles/hr-head/capture-chromium.sh \
#     node scripts/manual/capture.mjs --role hr-head --base-url http://localhost:3000
# --no-zygote avoids a headless child-process stall seen under host CPU load.
# --disable-gpu, --disable-lcd-text, --disable-font-subpixel-positioning,
# --num-raster-threads=1 and --disable-partial-raster keep glyph rasterisation
# and tile compositing pixel-identical across browser launches.
exec /opt/chromium/chrome "$@" --no-zygote --disable-gpu --disable-lcd-text --disable-font-subpixel-positioning --num-raster-threads=1 --disable-partial-raster
