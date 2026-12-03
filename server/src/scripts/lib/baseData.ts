import bcrypt from 'bcrypt';
import { Customer, JobChecklist, Setting, User } from '../../models';
import { syncDefaultRoles } from '../../services/roleService';
import type { RoleKey } from '../../config/permissions';

export const DEMO_PASSWORD = 'Demo@12345';

export const DEMO_USERS: { key: string; name: string; email: string; role: RoleKey; title: string; phone: string }[] = [
  { key: 'owner', name: 'Farah Siddiqui', email: 'owner@printshop.demo', role: 'owner', title: 'Owner / Admin', phone: '+971 50 100 0001' },
  { key: 'operations', name: 'Alisha D’Souza', email: 'alisha@printshop.demo', role: 'operations', title: 'Accounts & Operations', phone: '+971 50 100 0002' },
  { key: 'support', name: 'Priya Nair', email: 'support@printshop.demo', role: 'support', title: 'Customer Support', phone: '+971 50 100 0003' },
  { key: 'designer', name: 'Karan Mehta', email: 'designer@printshop.demo', role: 'designer', title: 'Graphic Designer', phone: '+971 50 100 0004' },
  { key: 'designer2', name: 'Lina Haddad', email: 'designer2@printshop.demo', role: 'designer', title: 'Graphic Designer', phone: '+971 50 100 0005' },
  { key: 'production', name: 'Suresh Kumar', email: 'production@printshop.demo', role: 'production', title: 'Production Lead', phone: '+971 50 100 0006' },
  { key: 'installer', name: 'Joseph Thomas', email: 'installer@printshop.demo', role: 'production', title: 'Installation Technician', phone: '+971 50 100 0007' },
];

export const JOB_TYPES = [
  'Flex Banner', 'Acrylic LED Signage', 'Vinyl Sticker / Wall Graphics', 'Vehicle Branding', 'Roll-up Standee',
  'Business Cards / Offset Print', 'Shop Front Signboard', 'Window Frosting',
];

const COMMON_QC = ['Dimensions verified', 'Material verified', 'Printing quality checked', 'Finishing completed', 'Quantity verified', 'Artwork matches approved version', 'Final product photographed'];

export const CHECKLISTS: Record<string, string[]> = {
  'Flex Banner': [...COMMON_QC, 'Eyelets fixed at correct spacing', 'Edges hemmed / welded'],
  'Acrylic LED Signage': [...COMMON_QC, 'LED modules tested (all lit)', 'Power supply & wiring safety checked', 'Acrylic free of scratches; protective film on'],
  'Vehicle Branding': [...COMMON_QC, 'Vehicle surface cleaned & inspected before wrap', 'Panels aligned across doors and gaps', 'No bubbles / lifting edges'],
  'Business Cards / Offset Print': [...COMMON_QC, 'Colour matched to approved proof', 'Cutting / trimming accurate'],
  'Shop Front Signboard': [...COMMON_QC, 'Frame welded and painted', 'Mounting hardware packed', 'Lighting tested'],
};

export async function seedBaseData() {
  await syncDefaultRoles();
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const users: Record<string, any> = {};
  for (const u of DEMO_USERS) {
    const { key, ...data } = u;
    users[key] = await User.findOneAndUpdate({ email: u.email }, { $set: { ...data, active: true }, $setOnInsert: { passwordHash } }, { upsert: true, new: true });
  }
  await Setting.updateOne({ _id: 'global' }, { $set: { businessName: 'The Print Shop', currency: 'AED', jobTypes: JOB_TYPES } }, { upsert: true });
  for (const [jobType, items] of Object.entries(CHECKLISTS)) {
    await JobChecklist.updateOne({ jobType, kind: 'quality' }, { $set: { items: items.map((label) => ({ label, required: true })), active: true } }, { upsert: true });
  }
  const customers = [
    { name: 'Rahul Verma', company: 'Spice Route Restaurant', phone: '+971 55 234 1188', email: 'rahul@spiceroute.example', address: 'Shop 12, Al Karama, Dubai', source: 'walk_in' },
    { name: 'Sarah Mitchell', company: 'Bloom Florists', phone: '+971 52 778 4410', email: 'sarah@bloom.example', address: 'Jumeirah Beach Rd, Villa 43, Dubai', source: 'website' },
    { name: 'Ahmed Al Mansoori', company: 'Al Mansoori Logistics LLC', phone: '+971 50 991 2233', email: 'fleet@almansoori.example', address: 'Warehouse 7, Al Quoz Industrial 3, Dubai', source: 'referral' },
    { name: 'Neha Kapoor', company: 'FitZone Gym', phone: '+971 56 410 7765', email: 'neha@fitzone.example', address: 'Unit 3, Business Bay, Dubai', source: 'social_media' },
    { name: 'Daniel Okafor', company: '', phone: '+971 58 300 9021', email: 'daniel.okafor@example.com', address: 'JLT Cluster D, Dubai', source: 'phone' },
  ];
  const custDocs: any[] = [];
  for (const c of customers) custDocs.push(await Customer.findOneAndUpdate({ phone: c.phone }, { $set: { ...c, createdBy: users.support._id } }, { upsert: true, new: true }));
  return { users, customers: custDocs };
}
