import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { Prisma } from '../generated-prisma/index.js';
import { PrismaClient as MysqlClient } from '../generated-prisma/index.js';
import { PrismaClient as PostgresClient } from '../generated-prisma-postgres/index.js';

const insertOrder = [
  'user',
  'productCategory',
  'product',
  'customer',
  'freezer',
  'freezerTransaction',
  'freezerVerification',
  'booking',
  'bookingItem',
  'bodegaOrder',
  'bodegaOrderItem',
  'stockReceiving',
  'stockReceivingItem',
  'stockReceivingPhoto',
  'deliveryRun',
  'deliveryStop',
  'deliveryItem',
  'customerInvoice',
  'paymentTransaction',
  'routeReconciliation',
  'userNotificationState',
  'inventoryLedger',
  'boDiscrepancy',
  'selectaPosQuota',
  'selectaPosQuotaEntry',
  'auditLog',
  'systemSetting',
  'stockAdjustmentRequest',
] as const;

function toInput(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Prisma.Decimal.isDecimal(value)) return value.toString();
  if (value instanceof Date) return value;
  if (typeof value === 'bigint') return Number(value);
  if (Array.isArray(value)) return value.map(toInput);
  if (typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, child]) => [key, toInput(child)]),
    );
  }
  return value;
}

async function main() {
  const directUrl = process.env.SUPABASE_DIRECT_URL?.trim() || process.env.SUPABASE_DATABASE_URL?.trim();
  if (!directUrl) {
    throw new Error('Set SUPABASE_DIRECT_URL before copying Laragon data to Supabase.');
  }

  const mysql = new MysqlClient();
  const postgres = new PostgresClient({
    datasources: { db: { url: directUrl } },
  });

  try {
    await mysql.$queryRawUnsafe('SELECT 1');
    await postgres.$queryRawUnsafe('SELECT 1');

    for (const table of [...insertOrder].reverse()) {
      const removed = await (postgres as any)[table].deleteMany();
      console.log(`cleared ${table}: ${removed.count}`);
    }

    for (const table of insertOrder) {
      const rows = await (mysql as any)[table].findMany();
      const data = rows.map((row: unknown) => toInput(row));
      for (let index = 0; index < data.length; index += 100) {
        const chunk = data.slice(index, index + 100);
        if (chunk.length) await (postgres as any)[table].createMany({ data: chunk });
      }
      console.log(`copied ${table}: ${data.length}`);
    }

    const adminPassword = await bcrypt.hash(process.env.INITIAL_ADMIN_PASSWORD || 'admin123', 10);
    const staffPassword = await bcrypt.hash(process.env.INITIAL_STAFF_PASSWORD || 'staff123', 10);
    const accounts = [
      { id: 'USR-ADMIN', username: 'admin', name: 'Dealer Admin', email: 'admin@selecta.com', role: 'Admin', passwordHash: adminPassword, phone: '0917-000-0001', accessKey: 'SELECTA-ADMIN-2026', status: 'Active' },
      { id: 'USR-STAFF', username: 'staff', name: 'Dealer Staff', email: 'staff@selecta.com', role: 'Staff', passwordHash: staffPassword, phone: '0917-000-0002', accessKey: 'SELECTA-STAFF-2026', status: 'Active' },
    ];
    for (const account of accounts) {
      await postgres.user.upsert({
        where: { username: account.username },
        update: {},
        create: account,
      });
    }
    await postgres.systemSetting.upsert({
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
    console.log('Laragon records are now in Supabase. Existing account passwords were kept.');
  } finally {
    await mysql.$disconnect();
    await postgres.$disconnect();
  }
}

main().catch((error) => {
  console.error('Unable to copy Laragon data to Supabase:', error);
  process.exitCode = 1;
});
