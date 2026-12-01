/**
 * Demo catalogue for previews. Images are generated illustrations; the owner replaces them
 * with real photos from Products in the staff app.
 */
import sharp from 'sharp';
import { Product } from '../../models';

const esc = (s: string) => s.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!);

async function productArt(title: string, from: string, to: string, motif: string) {
  const w = 1200, h = 900;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>
  <rect width="100%" height="100%" fill="url(#g)"/>
  <g fill="#ffffff" fill-opacity="0.16">${motif}</g>
  <text x="80" y="${h - 110}" font-family="Arial, Helvetica, sans-serif" font-size="72" font-weight="700" fill="#ffffff">${esc(title)}</text>
  <rect x="80" y="${h - 80}" width="140" height="10" rx="5" fill="#ffffff" fill-opacity="0.8"/>
</svg>`;
  return sharp(Buffer.from(svg)).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
}

const M = {
  banner: '<rect x="160" y="140" width="880" height="380" rx="12"/><circle cx="200" cy="180" r="16"/><circle cx="1000" cy="180" r="16"/><circle cx="200" cy="480" r="16"/><circle cx="1000" cy="480" r="16"/>',
  led: '<text x="600" y="420" font-family="Arial" font-size="260" font-weight="900" text-anchor="middle">LED</text><circle cx="300" cy="520" r="20"/><circle cx="600" cy="520" r="20"/><circle cx="900" cy="520" r="20"/>',
  vinyl: '<path d="M200 520 L520 160 L840 520 Z"/><circle cx="880" cy="260" r="120"/>',
  vehicle: '<rect x="160" y="220" width="720" height="280" rx="30"/><rect x="880" y="300" width="200" height="200" rx="24"/><circle cx="320" cy="520" r="70"/><circle cx="900" cy="520" r="70"/>',
  standee: '<rect x="470" y="90" width="260" height="520" rx="8"/><rect x="430" y="610" width="340" height="40" rx="12"/>',
  cards: '<rect x="220" y="180" width="560" height="320" rx="20" transform="rotate(-8 500 340)"/><rect x="420" y="220" width="560" height="320" rx="20" transform="rotate(6 700 380)"/>',
  shopfront: '<rect x="140" y="130" width="920" height="170" rx="10"/><rect x="180" y="340" width="380" height="300"/><rect x="640" y="340" width="380" height="300"/>',
  frosting: '<rect x="200" y="110" width="360" height="520" rx="6"/><rect x="640" y="110" width="360" height="520" rx="6"/><circle cx="380" cy="370" r="80" fill-opacity="0.5"/><circle cx="820" cy="370" r="80" fill-opacity="0.5"/>',
};

export const DEMO_PRODUCTS = [
  { name: 'Flex Banners', category: 'Banners & Display', art: ['#0f766e', '#134e4a', M.banner], featured: true, sortOrder: 1, startingPrice: 1500, priceUnit: 'per sq ft', leadTime: '1–2 working days',
    shortDescription: 'Weather-resistant frontlit and backlit flex for shop fronts, events and promotions.',
    description: 'High-resolution solvent and eco-solvent printing on 340–510 gsm flex. Finished with hemmed edges and brass eyelets, ready to hang indoors or outdoors.',
    features: ['Frontlit, backlit or blockout flex', 'Hemmed edges and eyelets every 2 ft', 'Any size up to 5 m wide', 'UV-resistant inks for outdoor use'] },
  { name: 'Roll-up Standees', category: 'Banners & Display', art: ['#7c3aed', '#4c1d95', M.standee], sortOrder: 2, startingPrice: 22500, priceUnit: 'each, with stand', leadTime: '2 working days',
    shortDescription: 'Portable pull-up banners with aluminium stand and carry bag.',
    description: 'Anti-curl PVC graphic on a sturdy aluminium roll-up base. Sets up in under a minute, ideal for exhibitions, receptions and store promotions.',
    features: ['850 × 2000 mm standard, other sizes on request', 'Anti-curl, scratch-resistant media', 'Padded carry bag included', 'Replacement graphics available'] },
  { name: '3D Acrylic LED Signage', category: 'Signage', art: ['#1d4ed8', '#0f172a', M.led], featured: true, sortOrder: 3, priceUnit: 'price on request', leadTime: '7–10 working days',
    shortDescription: 'Front-lit and back-lit 3D letters that make your brand glow day and night.',
    description: 'Laser-cut cast acrylic letters with energy-efficient LED modules, mounted on ACP or directly on the wall. Designed, fabricated and installed by our team.',
    features: ['Front-lit, back-lit (halo) or side-lit', 'Weatherproof LED modules and power supply', 'Site survey and installation included', '1-year workmanship warranty'] },
  { name: 'Shop Front Signboards', category: 'Signage', art: ['#b45309', '#78350f', M.shopfront], sortOrder: 4, startingPrice: 350000, priceUnit: 'installed', leadTime: '5–8 working days',
    shortDescription: 'ACP, lightbox and flex-face signboards built to municipality specifications.',
    description: 'Complete shop front signage: steel frame, ACP cladding, lightbox or flex face, lighting and installation, with help on permit drawings.',
    features: ['ACP, lightbox or flex face', 'Steel frame fabrication', 'Permit drawing support', 'Professional installation'] },
  { name: 'Vehicle Branding', category: 'Vehicle Graphics', art: ['#dc2626', '#7f1d1d', M.vehicle], featured: true, sortOrder: 5, startingPrice: 120000, priceUnit: 'per side panel', leadTime: '3–4 working days',
    shortDescription: 'Full and partial wraps for vans, cars and fleets using premium cast vinyl.',
    description: 'Printed on 3M / Avery cast vinyl with protective lamination. Our installers work in a clean bay and handle doors, curves and rivets for a bubble-free finish.',
    features: ['Full wrap, partial wrap or cut lettering', 'Cast vinyl with lamination', 'Fleet discounts available', 'Removable without paint damage'] },
  { name: 'Vinyl Stickers & Wall Graphics', category: 'Vinyl & Stickers', art: ['#db2777', '#831843', M.vinyl], sortOrder: 6, startingPrice: 2500, priceUnit: 'per sq ft', leadTime: '2–3 working days',
    shortDescription: 'Custom-cut stickers, labels and wall murals for offices, retail and homes.',
    description: 'Printed and contour-cut vinyl in gloss, matte or textured finishes. Wall graphics are applied by our team for a seamless result.',
    features: ['Contour-cut to any shape', 'Indoor and outdoor grades', 'Removable and permanent adhesives', 'Installation available'] },
  { name: 'Window Frosting', category: 'Vinyl & Stickers', art: ['#0891b2', '#164e63', M.frosting], sortOrder: 7, startingPrice: 3000, priceUnit: 'per sq ft, installed', leadTime: '2–3 working days',
    shortDescription: 'Frosted and etched-glass vinyl for privacy with your logo or pattern.',
    description: 'Sand-blast effect vinyl for glass partitions, meeting rooms and shop windows, with optional logo cut-outs and safety strips.',
    features: ['Plain, gradient or patterned', 'Logo cut-outs', 'Glass safety manifestation strips', 'Installed by our team'] },
  { name: 'Business Cards & Offset Print', category: 'Print', art: ['#4b5563', '#111827', M.cards], sortOrder: 8, startingPrice: 12500, priceUnit: 'per 500 cards', leadTime: '3–4 working days',
    shortDescription: 'Premium business cards, letterheads, flyers and brochures.',
    description: 'Offset and digital printing on premium stocks with matte or gloss lamination, spot UV, foil and rounded corners.',
    features: ['350–450 gsm premium card', 'Matte, gloss or soft-touch lamination', 'Spot UV and foil options', 'Free design check before print'] },
];

/** Inserts the demo catalogue if no products exist. Returns how many were created. */
export async function seedDemoProducts(log: (m: string) => void = console.log) {
  if ((await Product.estimatedDocumentCount()) > 0) return 0;
  for (const { art, ...p } of DEMO_PRODUCTS) {
    const img = await productArt(p.name, art[0], art[1], art[2]);
    const slug = p.name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    await Product.create({ ...p, slug, active: true, image: { data: img.data, contentType: 'image/webp', width: img.info.width, height: img.info.height }, imageUpdatedAt: new Date() });
  }
  log(`• Product catalogue: ${DEMO_PRODUCTS.length} demo products`);
  return DEMO_PRODUCTS.length;
}
