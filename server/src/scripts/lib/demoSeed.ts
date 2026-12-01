/**
 * Loads the demo staff accounts and sample jobs by driving the real API in-process,
 * so every record goes through the same validation, permissions and audit logging as the UI.
 * Assumes a connected, empty database.
 */
import { env } from '../../config/env';
import { createApp } from '../../app';
import { seedBaseData } from './baseData';
import { loginAll, runScenario } from './lifecycle';
import { seedDemoProducts } from './demoProducts';

export async function seedDemoData(log: (m: string) => void = console.log) {
  // The in-process HTTP client talks plain HTTP, so Secure cookies must be off while seeding.
  const prevSecure = env.cookieSecure;
  env.cookieSecure = false;
  try {
    const { customers } = await seedBaseData();
    await seedDemoProducts(log);
    const app = createApp({ logRequests: false });
    const { s, ids } = await loginAll(app);
    const c = (i: number) => ({ id: String(customers[i]._id) });

    log('• Job 1: full lifecycle (Acrylic LED signage with installation)');
    await runScenario(s, ids, { customer: c(0), jobType: 'Acrylic LED Signage', requirements: '3D acrylic letters with front-lit LEDs for restaurant entrance', dimensions: '2400 x 600', unit: 'mm', quantity: 1, materials: '10mm cast acrylic, ACP backing', finishing: 'Front-lit LED, powder-coated returns', amount: 650000, advance: 325000, installation: true, priority: 'high', log });

    log('• Job 2: in production (vehicle branding)');
    await runScenario(s, ids, { customer: c(2), jobType: 'Vehicle Branding', requirements: 'Full side branding on 3 delivery vans', dimensions: 'Van side panels', unit: 'pcs', quantity: 3, materials: '3M IJ180 cast vinyl + lamination', finishing: 'Contour cut, lamination', amount: 1260000, advance: 600000, deadlineDays: 4, stopAt: 'production', log });

    log('• Job 3: awaiting customer approval (roll-up standees)');
    await runScenario(s, ids, { customer: c(3), jobType: 'Roll-up Standee', requirements: '2 roll-up standees for gym opening', dimensions: '850 x 2000', unit: 'mm', quantity: 2, materials: 'Anti-curl PVC', finishing: 'Aluminium roll-up stand + bag', amount: 90000, advance: 45000, deadlineDays: 3, stopAt: 'customer_approval', log });

    log('• Job 4: confirmed, awaiting assignment (flex banner)');
    await runScenario(s, ids, { customer: c(1), jobType: 'Flex Banner', requirements: 'Mother’s Day promotional banner for shop front', dimensions: '6 x 3', unit: 'ft', quantity: 1, materials: '440gsm frontlit flex', finishing: 'Eyelets every 2ft, hemmed edges', amount: 42000, advance: 20000, deadlineDays: 2, priority: 'urgent', stopAt: 'confirmed', log });

    log('• Open enquiries');
    await runScenario(s, ids, { customer: { name: 'Omar Khalid', company: 'Khalid Electronics', phone: '+971 54 662 1290', email: 'omar@khalidelec.example', address: 'Naif Rd, Deira', source: 'walk_in' }, jobType: 'Shop Front Signboard', requirements: 'New shop front signboard with lightbox', dimensions: '5 x 1.2', unit: 'm', quantity: 1, amount: 480000, advance: 0, stopAt: 'quoted', log });
    await runScenario(s, ids, { customer: c(4), jobType: 'Business Cards / Offset Print', requirements: '500 business cards, matte lamination, rounded corners', quantity: 500, unit: 'pcs', amount: 25000, advance: 0, stopAt: 'enquiry', log });
    const lost = await runScenario(s, ids, { customer: c(1), jobType: 'Window Frosting', requirements: 'Frosted vinyl with logo cut-outs for 4 windows', amount: 180000, advance: 0, stopAt: 'quoted', log });
    await s.support.ok(s.support.post(`/api/enquiries/${lost.enquiry._id}/status`, { status: 'lost', lostReason: 'Customer chose a cheaper vendor' }), 'mark lost');

  } finally {
    env.cookieSecure = prevSecure;
  }
}
