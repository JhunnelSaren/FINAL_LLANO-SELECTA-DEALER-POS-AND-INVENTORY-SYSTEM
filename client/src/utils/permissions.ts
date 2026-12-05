export const MODULE_KEYS = [
  'dashboard',
  'orders-delivery',
  'inventory',
  'stores-freezers',
  'sales-reports',
  'sales-quota',
  'sales-analytics',
] as const;

export type ModuleKey = (typeof MODULE_KEYS)[number];

export interface ModuleDefinition {
  key: ModuleKey;
  label: string;
  shortLabel: string;
  description: string;
}

export const MODULE_DEFINITIONS: ModuleDefinition[] = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    shortLabel: 'Dashboard',
    description: 'Operations overview, daily metrics, and recent activity.',
  },
  {
    key: 'orders-delivery',
    label: 'Orders & Delivery',
    shortLabel: 'Orders & Delivery',
    description: 'Bookings, Stock Receiving, Prepare & Load, and Delivery tracking.',
  },
  {
    key: 'inventory',
    label: 'Inventory',
    shortLabel: 'Inventory',
    description: 'Stock levels, Damaged/BO monitor, and Stock Ledger.',
  },
  {
    key: 'stores-freezers',
    label: 'Stores & Freezers',
    shortLabel: 'Stores & Freezers',
    description: 'Customer stores, Freezers & Verification, and Dealer Bodega Freezers.',
  },
  {
    key: 'sales-reports',
    label: 'Sales & Reports: Receipts & Daily Collection',
    shortLabel: 'Receipts & Collection',
    description: 'Receipts & Customer Bills and Daily Collection & Remittance.',
  },
  {
    key: 'sales-quota',
    label: 'Sales & Reports: Selecta POS Quota',
    shortLabel: 'POS Quota',
    description: 'Monthly Selecta POS sales quota tracker.',
  },
  {
    key: 'sales-analytics',
    label: 'Sales & Reports: Business Reports',
    shortLabel: 'Reports',
    description: 'Sales, fulfillment, receivables, cash discrepancy, and freezer reports.',
  },
];

export const DEFAULT_STAFF_MODULES: ModuleKey[] = [
  'dashboard',
  'orders-delivery',
  'inventory',
  'sales-reports',
];

const VALID_MODULE_SET = new Set<string>(MODULE_KEYS);

export function resolveUserModules(user?: { role?: string; permissions?: string[] | null } | null): ModuleKey[] {
  if (!user) return [];
  if (user.role === 'Admin') return [...MODULE_KEYS];
  if (!Array.isArray(user.permissions)) return [...DEFAULT_STAFF_MODULES];
  const unique = new Set<ModuleKey>();
  for (const key of user.permissions) {
    if (typeof key === 'string' && VALID_MODULE_SET.has(key)) {
      unique.add(key as ModuleKey);
    }
  }
  return MODULE_KEYS.filter((key) => unique.has(key));
}

export function hasModulePermission(
  user: { role?: string; permissions?: string[] | null } | null | undefined,
  moduleKey: ModuleKey,
): boolean {
  if (!user) return false;
  if (user.role === 'Admin') return true;
  return resolveUserModules(user).includes(moduleKey);
}
