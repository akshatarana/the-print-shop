import sharp from 'sharp';

/** Generates realistic-looking placeholder images (artwork proofs, site photos) for demos/tests. */
export async function makeImage(title: string, subtitle: string, color = '#1e3a5f', w = 1600, h = 1000): Promise<Buffer> {
  const esc = (s: string) => s.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <rect width="100%" height="100%" fill="${color}"/>
    <rect x="60" y="60" width="${w - 120}" height="${h - 120}" fill="none" stroke="#ffffff" stroke-opacity="0.5" stroke-width="6" stroke-dasharray="24 12"/>
    <text x="50%" y="45%" font-family="Arial, Helvetica, sans-serif" font-size="${Math.round(w / 14)}" font-weight="700" fill="#ffffff" text-anchor="middle">${esc(title)}</text>
    <text x="50%" y="60%" font-family="Arial, Helvetica, sans-serif" font-size="${Math.round(w / 32)}" fill="#e2e8f0" text-anchor="middle">${esc(subtitle)}</text>
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 90 }).toBuffer();
}
