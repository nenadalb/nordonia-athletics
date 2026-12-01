// Builds the phone-install icons from nordonia-logo.png (run automatically by the workflow before each build).
// Replace nordonia-logo.png with the official Knights mascot and the icons follow.
import sharp from 'sharp';

const BG = { r: 255, g: 255, b: 255, alpha: 1 }; // white behind the logo (the logo's black outline and green read best on white)
const src = new URL('./nordonia-logo.png', import.meta.url).pathname;

async function icon(file, size, scale) {
  const inner = Math.round(size * scale);
  const logo = await sharp(src).resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: BG } })
    .composite([{ input: logo, gravity: 'centre' }])
    .png()
    .toFile(new URL(`./${file}`, import.meta.url).pathname);
  console.log('wrote', file);
}

await icon('icon-192.png', 192, 0.86);
await icon('icon-512.png', 512, 0.86);
await icon('icon-maskable-512.png', 512, 0.62); // extra padding so Android's circle/squircle crop never clips the logo
await icon('apple-touch-icon.png', 180, 0.86);
