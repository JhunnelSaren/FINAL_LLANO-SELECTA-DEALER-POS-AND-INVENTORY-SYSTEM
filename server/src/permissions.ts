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

export const DEFAULT_STAFF_MODULES: ModuleKey[] = [
  'dashboard',
  'orders-delivery',
  'inventory',
  'sales-reports',
];

const VALID_MODULE_SET = new Set<string>(MODULE_KEYS);

export function normalizeModuleKeys(input: unknown): ModuleKey[] {
  if (!Array.isArray(input)) return [];
  const unique = new Set<ModuleKey>();
  for (const item of input) {
    if (typeof item === 'string' && VALID_MODULE_SET.has(item)) {
      unique.add(item as ModuleKey);
    }
  }
  return MODULE_KEYS.filter((key) => unique.has(key));
}

export function parseUserPermissions(raw?: string | null, role?: string): ModuleKey[] {
  if (role === 'Admin') return [...MODULE_KEYS];
  if (!raw || !raw.trim()) return [...DEFAULT_STAFF_MODULES];

  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return normalizeModuleKeys(parsed);
    }
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.modules)) {
      return normalizeModuleKeys(parsed.modules);
    }
  } catch {
    // Fall back to standard staff modules when legacy permissions text is invalid.
  }
  return [...DEFAULT_STAFF_MODULES];
}

export function serializeUserPermissions(modules: unknown): string {
  return JSON.stringify({ modules: normalizeModuleKeys(modules) });
}

export function hasModulePermission(
  user: { role?: string; permissions?: string[] } | undefined,
  moduleKey: ModuleKey,
): boolean {
  if (!user) return false;
  if (user.role === 'Admin') return true;
  const resolved = Array.isArray(user.permissions) ? user.permissions : DEFAULT_STAFF_MODULES;
  return resolved.includes(moduleKey);
}
