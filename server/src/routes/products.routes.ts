import { Router, Response } from 'express';
import prisma from '../db.js';
import { authenticateToken, requireRole, recordAudit, AuthenticatedRequest } from '../auth.js';

const router = Router();

function enrichProduct(p: any) {
  const availableStock = Math.max(0, p.stock - p.reservedStock);
  return {
    ...p,
    sku: p.sku || p.id,
    dealerPrice: Number(p.dealerPrice ?? 0),
    sellingPrice: Number(p.sellingPrice ?? 0),
    srp: Number(p.srp ?? 0),
    availableStock,
    isLowStock: availableStock <= p.minStock,
  };
}

async function listAllCategoryNames(): Promise<string[]> {
  const [savedCategories, products] = await Promise.all([
    prisma.productCategory.findMany({ orderBy: { name: 'asc' } }).catch(() => []),
    prisma.product.findMany({ select: { category: true } }),
  ]);
  const byLower = new Map<string, string>();
  for (const row of savedCategories) {
    const clean = row.name.trim();
    if (clean) byLower.set(clean.toLowerCase(), clean);
  }
  for (const prod of products) {
    const clean = prod.category?.trim();
    if (clean && !byLower.has(clean.toLowerCase())) {
      byLower.set(clean.toLowerCase(), clean);
    }
  }
  return Array.from(byLower.values()).sort((a, b) => a.localeCompare(b));
}

async function ensureCategory(categoryName: string): Promise<string> {
  const clean = categoryName.trim();
  const existing = await prisma.productCategory.findMany().catch(() => []);
  const matched = existing.find((c) => c.name.trim().toLowerCase() === clean.toLowerCase());
  if (matched) return matched.name;
  const created = await prisma.productCategory.create({ data: { name: clean } }).catch(() => null);
  return created?.name || clean;
}

// GET /api/products/categories
router.get('/categories', authenticateToken, async (_req, res: Response) => {
  try {
    const categories = await listAllCategoryNames();
    res.json(categories);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/products/categories (Admin only)
router.post('/categories', authenticateToken, requireRole('Admin'), async (req: AuthenticatedRequest, res: Response) => {
  const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (!rawName) {
    return res.status(400).json({ error: 'Category name is required.' });
  }
  try {
    const category = await ensureCategory(rawName);
    const categories = await listAllCategoryNames();
    await recordAudit('Add Product Category', 'Product Catalog', req.user?.name || 'Admin', { category });
    res.status(201).json({ category, categories });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ─── FLAVORS ──────────────────────────────────────────────────────────────────

// GET /api/products/flavors?category=CORNETTO  (returns standalone + product-derived flavors)
router.get('/flavors', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const filterCategory = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const [savedFlavors, products] = await Promise.all([
      prisma.productFlavor.findMany({ orderBy: { name: 'asc' } }).catch(() => []),
      prisma.product.findMany({ select: { category: true, flavor: true, name: true } }),
    ]);
    const byKey = new Map<string, { name: string; category: string }>();
    for (const row of savedFlavors) {
      const name = row.name.trim();
      const cat = row.category.trim();
      if (name && cat) byKey.set(`${cat.toLowerCase()}::${name.toLowerCase()}`, { name, category: cat });
    }
    for (const prod of products) {
      const name = prod.flavor?.trim() || prod.name?.trim();
      const cat = prod.category?.trim();
      if (name && cat) {
        const key = `${cat.toLowerCase()}::${name.toLowerCase()}`;
        if (!byKey.has(key)) byKey.set(key, { name, category: cat });
      }
    }
    let result = Array.from(byKey.values()).sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
    if (filterCategory) {
      const lower = filterCategory.toLowerCase();
      result = result.filter(f => f.category.toLowerCase() === lower);
    }
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/products/flavors (Admin only) — add a standalone flavor for a category
router.post('/flavors', authenticateToken, requireRole('Admin'), async (req: AuthenticatedRequest, res: Response) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
  if (!name || !category) {
    return res.status(400).json({ error: 'Flavor name and category are required.' });
  }
  try {
    const resolvedCategory = await ensureCategory(category);
    const existing = await prisma.productFlavor.findMany().catch(() => []);
    const duplicate = existing.find(
      (f) => f.name.trim().toLowerCase() === name.toLowerCase()
        && f.category.trim().toLowerCase() === resolvedCategory.toLowerCase(),
    );
    if (duplicate) {
      return res.status(409).json({ error: `"${name}" already exists under ${resolvedCategory}.` });
    }
    const flavor = await prisma.productFlavor.create({ data: { name, category: resolvedCategory } });
    await recordAudit('Add Product Flavor', 'Product Catalog', req.user?.name || 'Admin', { name, category: resolvedCategory });
    res.status(201).json(flavor);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/products/flavors/:id (Admin only)
router.delete('/flavors/:id', authenticateToken, requireRole('Admin'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    await prisma.productFlavor.delete({ where: { id: req.params.id } });
    await recordAudit('Delete Product Flavor', 'Product Catalog', req.user?.name || 'Admin', { id: req.params.id });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/products
router.get('/', authenticateToken, async (_req, res: Response) => {
  try {
    const products = await prisma.product.findMany({
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });

    res.json(products.map(enrichProduct));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/products (Admin only)
router.post('/', authenticateToken, requireRole('Admin'), async (req: AuthenticatedRequest, res: Response) => {
  const { id, sku, name, category, flavor, unit, dealerPrice, sellingPrice, srp, minStock, stock, barcode } = req.body;
  try {
    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanCategory = typeof category === 'string' ? category.trim() : '';
    if (!cleanName || !cleanCategory) {
      return res.status(400).json({ error: 'Product name and category are required.' });
    }

    const prefix = cleanCategory.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase() || 'PRD';
    const generatedSku = `${prefix}-${Date.now().toString().slice(-6)}`;
    const cleanSku = typeof sku === 'string' && sku.trim() ? sku.trim() : generatedSku;
    const productId = typeof id === 'string' && id.trim() ? id.trim() : cleanSku;

    const existing = await prisma.product.findFirst({
      where: { OR: [{ id: productId }, { sku: cleanSku }] },
    });

    if (existing) {
      return res.status(400).json({ error: 'Product with this ID or SKU already exists.' });
    }

    const resolvedCategory = await ensureCategory(cleanCategory);
    const resolvedSellingPrice = sellingPrice !== undefined && sellingPrice !== '' ? Number(sellingPrice) : (Number(dealerPrice) || 0);
    const resolvedDealerPrice = dealerPrice !== undefined && dealerPrice !== '' ? Number(dealerPrice) : resolvedSellingPrice;

    const product = await prisma.product.create({
      data: {
        id: productId,
        sku: cleanSku,
        name: cleanName,
        category: resolvedCategory,
        flavor: flavor?.trim() || null,
        unit: unit || 'Piece',
        dealerPrice: resolvedDealerPrice,
        sellingPrice: resolvedSellingPrice,
        srp: Number(srp) || 0,
        minStock: minStock !== undefined && minStock !== '' ? Number(minStock) : 15,
        stock: Number(stock) || 0,
        barcode: barcode || null,
      },
    });

    if (product.stock > 0) {
      await prisma.inventoryLedger.create({
        data: {
          productId: product.id,
          productName: product.name,
          category: product.category,
          movementType: 'Physical Adjustment',
          changeQty: product.stock,
          runningSaleable: product.stock,
          runningQuarantine: 0,
          reference: 'Initial Stock Setup',
          staffName: req.user?.name || 'Admin',
          notes: 'Initial inventory quantity upon catalog entry',
        },
      });
    }

    await recordAudit('Create Product', 'Product Catalog', req.user?.name || 'Admin', {
      id: product.id,
      name: product.name,
      category: product.category,
      flavor: product.flavor,
    });
    res.status(201).json(enrichProduct(product));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/products/:id
router.put('/:id', authenticateToken, requireRole('Admin'), async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { sku, name, category, flavor, unit, dealerPrice, sellingPrice, srp, minStock, barcode, isActive } = req.body;
  try {
    if (sku !== undefined && String(sku).trim()) {
      const duplicate = await prisma.product.findFirst({ where: { id: { not: id }, sku: String(sku).trim() } });
      if (duplicate) return res.status(409).json({ error: 'This product SKU is already in use.' });
    }
    const resolvedCategory = category?.trim() ? await ensureCategory(category.trim()) : undefined;

    const updated = await prisma.product.update({
      where: { id },
      data: {
        sku: sku === undefined || !String(sku).trim() ? undefined : String(sku).trim(),
        name: name?.trim(),
        category: resolvedCategory,
        flavor: flavor !== undefined ? (flavor?.trim() || null) : undefined,
        unit,
        dealerPrice: dealerPrice !== undefined ? Number(dealerPrice) : undefined,
        sellingPrice: sellingPrice !== undefined ? Number(sellingPrice) : undefined,
        srp: srp !== undefined ? Number(srp) : undefined,
        minStock: minStock !== undefined ? Number(minStock) : undefined,
        barcode,
        isActive,
      },
    });

    await recordAudit('Update Product', 'Product Catalog', req.user?.name || 'Admin', {
      id,
      name: updated.name,
      category: updated.category,
      flavor: updated.flavor,
    });
    res.json(enrichProduct(updated));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/products/adjust (Inventory count adjustment - Admin only)
router.post('/adjust', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  const { productId, newPhysicalStock, reason, notes } = req.body;
  try {
    if (req.user?.role !== 'Admin') {
      return res.status(403).json({
        error: 'Permission required: Staff members must request approval from an Admin before Stocks on Hand can be edited.',
      });
    }

    if (!productId || newPhysicalStock === undefined || !reason) {
      return res.status(400).json({ error: 'Product ID, new physical stock count, and reason are required.' });
    }
    const targetStock = Number(newPhysicalStock);
    if (!Number.isInteger(targetStock) || targetStock < 0) {
      return res.status(400).json({ error: 'Physical stock must be a whole number of zero or more.' });
    }
    const adjustment = await prisma.$transaction(async (tx) => {
      const product = await tx.product.findUnique({ where: { id: String(productId) } });
      if (!product) throw new Error('PRODUCT_NOT_FOUND');
      const changeQty = targetStock - product.stock;
      const updated = await tx.product.update({ where: { id: product.id }, data: { stock: targetStock } });
      await tx.inventoryLedger.create({
        data: {
          productId: product.id,
          productName: product.name,
          category: product.category,
          movementType: 'Physical Adjustment',
          changeQty,
          runningSaleable: targetStock,
          runningQuarantine: product.quarantineStock,
          reference: `ADJ-${Date.now().toString().slice(-6)}`,
          staffName: req.user?.name || 'Staff',
          notes: `${reason} - ${notes || 'Stock count adjustment'}`,
        },
      });
      return { product, updated, changeQty };
    });

    await recordAudit('Stock Adjustment', 'Inventory', req.user?.name || 'Staff', {
      productId,
      oldStock: adjustment.product.stock,
      newStock: targetStock,
      changeQty: adjustment.changeQty,
      reason,
    });

    res.json({ success: true, product: enrichProduct(adjustment.updated), changeQty: adjustment.changeQty });
  } catch (err: any) {
    if (err.message === 'PRODUCT_NOT_FOUND') return res.status(404).json({ error: 'Product not found.' });
    res.status(500).json({ error: err.message });
  }
});

export default router;
