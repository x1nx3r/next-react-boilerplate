import sharp from "sharp";

const source = "public/stc-logo.png";

async function resizeIcon(size, output, padded = false) {
  const inner = padded ? Math.round(size * 0.72) : size;
  const logo = await sharp(source)
    .resize(inner, inner, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();
  if (!padded) {
    await sharp(logo).png().toFile(output);
    return;
  }
  await sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    },
  })
    .composite([{ input: logo, gravity: "center" }])
    .png()
    .toFile(output);
}

await resizeIcon(192, "public/icons/icon-192.png");
await resizeIcon(512, "public/icons/icon-512.png");
await resizeIcon(512, "public/icons/icon-maskable-512.png", true);
await resizeIcon(180, "src/app/apple-icon.png", true);
