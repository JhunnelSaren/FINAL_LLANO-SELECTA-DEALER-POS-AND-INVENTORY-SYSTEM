import bcrypt from 'bcryptjs';
import prisma from '../src/db.js';
import { CATALOG_PRODUCTS } from './catalog-products.js';

async function main() {
  const adminPassword = await bcrypt.hash(process.env.INITIAL_ADMIN_PASSWORD || 'admin123', 10);
  const staffPassword = await bcrypt.hash(process.env.INITIAL_STAFF_PASSWORD || 'staff123', 10);
  const accounts = [
    { username: 'admin', name: 'Dealer Admin', email: 'admin@selecta.com', role: 'Admin', passwordHash: adminPassword, phone: '0917-000-0001', accessKey: 'SELECTA-ADMIN-2026' },
    { username: 'staff', name: 'Dealer Staff', email: 'staff@selecta.com', role: 'Staff', passwordHash: staffPassword, phone: '0917-000-0002', accessKey: 'SELECTA-STAFF-2026' },
  ];

  for (const account of accounts) {
    await prisma.user.upsert({
      where: { username: account.username },
      // Re-running setup should never reset a user-managed password or status.
      update: {},
      create: { id: account.username === 'admin' ? 'USR-ADMIN' : 'USR-STAFF', ...account, status: 'Active' },
    });
  }

  await prisma.systemSetting.upsert({
    where: { id: 'SYSTEM_SETTINGS' },
    update: {},
    create: {
      id: 'SYSTEM_SETTINGS',
      dealerName: 'Llano Selecta Dealer',
      address: 'Sayre Highway, Poblacion, Valencia City, Bukidnon',
      contactNumber: '0917-555-4321',
      receiptHeader: 'LLANO ICE CREAM DEALERSHIP - VALENCIA CITY',
      defaultQuotaTarget: 1000000,
      freezerTotalFee: 10000,
      freezerProductAllocation: 9000,
      freezerProcessingFee: 1000,
      allowNegativeStock: false,
    },
  });

  const categories = [...new Set(CATALOG_PRODUCTS.map((p) => p.category))];
  for (const name of categories) {
    await prisma.productCategory.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  }

  for (const product of CATALOG_PRODUCTS) {
    await prisma.product.upsert({
      where: { id: product.id },
      update: {},
      create: {
        ...product,
        stock: 0,
        quarantineStock: 0,
        reservedStock: 0,
        isActive: true,
      },
    });
  }
  console.log(`Default Admin and Staff accounts and ${CATALOG_PRODUCTS.length} Selecta catalog products are ready.`);
}

main()
  .catch((error) => {
    console.error('Unable to prepare the database:', error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
