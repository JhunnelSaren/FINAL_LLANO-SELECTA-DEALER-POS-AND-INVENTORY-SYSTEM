export interface CatalogProductSeed {
  id: string;
  sku: string;
  name: string;
  category: string;
  flavor: string;
  unit: string;
  dealerPrice: number;
  sellingPrice: number;
  srp: number;
  minStock: number;
}

export const CATALOG_PRODUCTS: CatalogProductSeed[] = [
  // STICKS (16)
  { id: 'STK-001', sku: 'STK-001', name: 'Selecta Sticks Cookies & Cream', category: 'STICKS', flavor: 'Cookies & Cream', unit: 'Pack', dealerPrice: 248.20, sellingPrice: 248.20, srp: 275.00, minStock: 15 },
  { id: 'STK-002', sku: 'STK-002', name: 'Selecta Sticks Choco Berry', category: 'STICKS', flavor: 'Choco Berry', unit: 'Pack', dealerPrice: 248.20, sellingPrice: 248.20, srp: 275.00, minStock: 15 },
  { id: 'STK-003', sku: 'STK-003', name: 'Selecta Sticks Milky Coffee', category: 'STICKS', flavor: 'Milky Coffee', unit: 'Pack', dealerPrice: 248.20, sellingPrice: 248.20, srp: 275.00, minStock: 15 },
  { id: 'STK-004', sku: 'STK-004', name: 'Selecta Sticks Watermelon', category: 'STICKS', flavor: 'Watermelon', unit: 'Pack', dealerPrice: 247.90, sellingPrice: 247.90, srp: 275.00, minStock: 15 },
  { id: 'STK-005', sku: 'STK-005', name: 'Selecta Sticks Rainbow Pop', category: 'STICKS', flavor: 'Rainbow Pop', unit: 'Pack', dealerPrice: 248.20, sellingPrice: 248.20, srp: 275.00, minStock: 15 },
  { id: 'STK-006', sku: 'STK-006', name: 'Selecta Sticks Chocky Sticks', category: 'STICKS', flavor: 'Chocky Sticks', unit: 'Pack', dealerPrice: 248.20, sellingPrice: 248.20, srp: 275.00, minStock: 15 },
  { id: 'STK-007', sku: 'STK-007', name: 'Selecta Sticks Boom Choco', category: 'STICKS', flavor: 'Boom Choco', unit: 'Pack', dealerPrice: 376.33, sellingPrice: 376.33, srp: 410.00, minStock: 15 },
  { id: 'STK-008', sku: 'STK-008', name: 'Selecta Sticks Boom C & C', category: 'STICKS', flavor: 'Boom C & C', unit: 'Pack', dealerPrice: 376.33, sellingPrice: 376.33, srp: 410.00, minStock: 15 },
  { id: 'STK-009', sku: 'STK-009', name: 'Selecta Sticks Bites Time', category: 'STICKS', flavor: 'Bites Time', unit: 'Pack', dealerPrice: 551.46, sellingPrice: 551.46, srp: 600.00, minStock: 15 },
  { id: 'STK-010', sku: 'STK-010', name: 'Selecta Sticks Bites Strawberry', category: 'STICKS', flavor: 'Bites Strawberry', unit: 'Pack', dealerPrice: 551.46, sellingPrice: 551.46, srp: 600.00, minStock: 15 },
  { id: 'STK-011', sku: 'STK-011', name: 'Selecta Sticks Boom Crunchy Max', category: 'STICKS', flavor: 'Boom Crunchy Max', unit: 'Pack', dealerPrice: 484.80, sellingPrice: 484.80, srp: 530.00, minStock: 15 },
  { id: 'STK-012', sku: 'STK-012', name: 'Selecta Sticks Boom Berry Crunchy', category: 'STICKS', flavor: 'Boom Berry Crunchy', unit: 'Pack', dealerPrice: 484.80, sellingPrice: 484.80, srp: 530.00, minStock: 15 },
  { id: 'STK-013', sku: 'STK-013', name: 'Selecta Wonder Waffle Sandwich', category: 'STICKS', flavor: 'Wonder Waffle Sandwich', unit: 'Pack', dealerPrice: 397.05, sellingPrice: 397.05, srp: 435.00, minStock: 15 },
  { id: 'STK-014', sku: 'STK-014', name: 'Selecta Sticks Almond Deluxe', category: 'STICKS', flavor: 'Almond Deluxe', unit: 'Pack', dealerPrice: 1101.71, sellingPrice: 1101.71, srp: 1200.00, minStock: 15 },
  { id: 'STK-015', sku: 'STK-015', name: 'Selecta Sticks Orange Blast', category: 'STICKS', flavor: 'Orange Blast', unit: 'Pack', dealerPrice: 248.20, sellingPrice: 248.20, srp: 275.00, minStock: 15 },
  { id: 'STK-016', sku: 'STK-016', name: 'Selecta Sticks Avocado Stick', category: 'STICKS', flavor: 'Avocado Stick', unit: 'Pack', dealerPrice: 297.80, sellingPrice: 297.80, srp: 330.00, minStock: 15 },

  // CUPS (6)
  { id: 'CUP-001', sku: 'CUP-001', name: 'Selecta Creamdae Choco', category: 'CUPS', flavor: 'Creamdae Choco', unit: 'Pack', dealerPrice: 264.70, sellingPrice: 264.70, srp: 290.00, minStock: 15 },
  { id: 'CUP-002', sku: 'CUP-002', name: 'Selecta Creamdae Ube', category: 'CUPS', flavor: 'Creamdae Ube', unit: 'Pack', dealerPrice: 264.70, sellingPrice: 264.70, srp: 290.00, minStock: 15 },
  { id: 'CUP-003', sku: 'CUP-003', name: 'Selecta Cup Mango', category: 'CUPS', flavor: 'Mango', unit: 'Pack', dealerPrice: 264.70, sellingPrice: 264.70, srp: 290.00, minStock: 15 },
  { id: 'CUP-004', sku: 'CUP-004', name: 'Selecta Cup Supreme C&C', category: 'CUPS', flavor: 'Sup C&C', unit: 'Pack', dealerPrice: 366.80, sellingPrice: 366.80, srp: 400.00, minStock: 15 },
  { id: 'CUP-005', sku: 'CUP-005', name: 'Selecta Cup Sup Choco Sundae', category: 'CUPS', flavor: 'Sup Choco Sundae', unit: 'Pack', dealerPrice: 366.80, sellingPrice: 366.80, srp: 400.00, minStock: 15 },
  { id: 'CUP-006', sku: 'CUP-006', name: 'Selecta Cup Sup Double Dutch', category: 'CUPS', flavor: 'Sup Double Dutch', unit: 'Pack', dealerPrice: 366.80, sellingPrice: 366.80, srp: 400.00, minStock: 15 },

  // CORNETTO (3)
  { id: 'COR-001', sku: 'COR-001', name: 'Selecta Cornetto Chocolate', category: 'CORNETTO', flavor: 'Chocolate', unit: 'Pack', dealerPrice: 484.80, sellingPrice: 484.80, srp: 530.00, minStock: 15 },
  { id: 'COR-002', sku: 'COR-002', name: 'Selecta Cornetto Cookies & Dream', category: 'CORNETTO', flavor: 'Cookies & Dream', unit: 'Pack', dealerPrice: 484.80, sellingPrice: 484.80, srp: 530.00, minStock: 15 },
  { id: 'COR-003', sku: 'COR-003', name: 'Selecta Cornetto Vanilla', category: 'CORNETTO', flavor: 'Vanilla', unit: 'Pack', dealerPrice: 484.80, sellingPrice: 484.80, srp: 530.00, minStock: 15 },

  // CORNETTO DISC (2)
  { id: 'DISC-001', sku: 'DISC-001', name: 'Selecta Cornetto Disc Cookies & Cream', category: 'CORNETTO DISC', flavor: 'Cookies & Cream', unit: 'Pack', dealerPrice: 661.80, sellingPrice: 661.80, srp: 720.00, minStock: 15 },
  { id: 'DISC-002', sku: 'DISC-002', name: 'Selecta Cornetto Disc Black Choco', category: 'CORNETTO DISC', flavor: 'Black Choco', unit: 'Pack', dealerPrice: 661.80, sellingPrice: 661.80, srp: 720.00, minStock: 15 },

  // SUPREME 1.3L (21)
  { id: 'SUP13-001', sku: 'SUP13-001', name: 'Selecta Supreme 1.3L Mana Choco', category: 'SUPREME 1.3L', flavor: 'Mana Choco', unit: 'Tub', dealerPrice: 252.50, sellingPrice: 252.50, srp: 280.00, minStock: 15 },
  { id: 'SUP13-002', sku: 'SUP13-002', name: 'Selecta Supreme 1.3L Hokaido', category: 'SUPREME 1.3L', flavor: 'Hokaido', unit: 'Tub', dealerPrice: 252.50, sellingPrice: 252.50, srp: 280.00, minStock: 15 },
  { id: 'SUP13-003', sku: 'SUP13-003', name: 'Selecta Supreme 1.3L Caramel', category: 'SUPREME 1.3L', flavor: 'Caramel', unit: 'Tub', dealerPrice: 252.50, sellingPrice: 252.50, srp: 280.00, minStock: 15 },
  { id: 'SUP13-004', sku: 'SUP13-004', name: 'Selecta Supreme 1.3L Pistacio', category: 'SUPREME 1.3L', flavor: 'Pistacio', unit: 'Tub', dealerPrice: 252.50, sellingPrice: 252.50, srp: 280.00, minStock: 15 },
  { id: 'SUP13-005', sku: 'SUP13-005', name: 'Selecta Supreme 1.3L Avocado Thick', category: 'SUPREME 1.3L', flavor: 'Avocado Thick', unit: 'Tub', dealerPrice: 252.50, sellingPrice: 252.50, srp: 280.00, minStock: 15 },
  { id: 'SUP13-006', sku: 'SUP13-006', name: 'Selecta Supreme 1.3L Mango Thick', category: 'SUPREME 1.3L', flavor: 'Mango Thick', unit: 'Tub', dealerPrice: 252.50, sellingPrice: 252.50, srp: 280.00, minStock: 15 },
  { id: 'SUP13-007', sku: 'SUP13-007', name: 'Selecta Supreme 1.3L Choco Almond', category: 'SUPREME 1.3L', flavor: 'Choco Almond', unit: 'Tub', dealerPrice: 252.50, sellingPrice: 252.50, srp: 280.00, minStock: 15 },
  { id: 'SUP13-008', sku: 'SUP13-008', name: 'Selecta Supreme 1.3L Thick Avocado', category: 'SUPREME 1.3L', flavor: 'Thick Avocado', unit: 'Tub', dealerPrice: 238.71, sellingPrice: 238.71, srp: 265.00, minStock: 15 },
  { id: 'SUP13-009', sku: 'SUP13-009', name: 'Selecta Supreme 1.3L Thick Choco', category: 'SUPREME 1.3L', flavor: 'Thick Choco', unit: 'Tub', dealerPrice: 238.71, sellingPrice: 238.71, srp: 265.00, minStock: 15 },
  { id: 'SUP13-010', sku: 'SUP13-010', name: 'Selecta Supreme 1.3L Thick Ube-Royal', category: 'SUPREME 1.3L', flavor: 'Thick Ube-Royal', unit: 'Tub', dealerPrice: 238.71, sellingPrice: 238.71, srp: 265.00, minStock: 15 },
  { id: 'SUP13-011', sku: 'SUP13-011', name: 'Selecta Supreme 1.3L Thick Vanilla', category: 'SUPREME 1.3L', flavor: 'Thick Vanilla', unit: 'Tub', dealerPrice: 238.71, sellingPrice: 238.71, srp: 265.00, minStock: 15 },
  { id: 'SUP13-012', sku: 'SUP13-012', name: 'Selecta Supreme 1.3L Thick Neapolitan', category: 'SUPREME 1.3L', flavor: 'Thick Neapolitan', unit: 'Tub', dealerPrice: 238.71, sellingPrice: 238.71, srp: 265.00, minStock: 15 },
  { id: 'SUP13-013', sku: 'SUP13-013', name: 'Selecta Supreme 1.3L Coffee Crumble', category: 'SUPREME 1.3L', flavor: 'Coffee Crumble', unit: 'Tub', dealerPrice: 238.71, sellingPrice: 238.71, srp: 265.00, minStock: 15 },
  { id: 'SUP13-014', sku: 'SUP13-014', name: 'Selecta Supreme 1.3L Cookies & Cream', category: 'SUPREME 1.3L', flavor: 'Cookies & Cream', unit: 'Tub', dealerPrice: 238.71, sellingPrice: 238.71, srp: 265.00, minStock: 15 },
  { id: 'SUP13-015', sku: 'SUP13-015', name: 'Selecta Supreme 1.3L Double Dutch', category: 'SUPREME 1.3L', flavor: 'Double Dutch', unit: 'Tub', dealerPrice: 238.71, sellingPrice: 238.71, srp: 265.00, minStock: 15 },
  { id: 'SUP13-016', sku: 'SUP13-016', name: 'Selecta Supreme 1.3L Rocky Road', category: 'SUPREME 1.3L', flavor: 'Rocky Road', unit: 'Tub', dealerPrice: 238.71, sellingPrice: 238.71, srp: 265.00, minStock: 15 },
  { id: 'SUP13-017', sku: 'SUP13-017', name: 'Selecta Supreme 1.3L Quezo Real', category: 'SUPREME 1.3L', flavor: 'Quezo Real', unit: 'Tub', dealerPrice: 238.71, sellingPrice: 238.71, srp: 265.00, minStock: 15 },
  { id: 'SUP13-018', sku: 'SUP13-018', name: 'Selecta Supreme 1.3L RR-CC', category: 'SUPREME 1.3L', flavor: 'RR-CC', unit: 'Tub', dealerPrice: 238.71, sellingPrice: 238.71, srp: 265.00, minStock: 15 },
  { id: 'SUP13-019', sku: 'SUP13-019', name: 'Selecta Supreme 1.3L CAF-CC', category: 'SUPREME 1.3L', flavor: 'CAF-CC', unit: 'Tub', dealerPrice: 238.71, sellingPrice: 238.71, srp: 265.00, minStock: 15 },
  { id: 'SUP13-020', sku: 'SUP13-020', name: 'Selecta Supreme 1.3L DD-CC', category: 'SUPREME 1.3L', flavor: 'DD-CC', unit: 'Tub', dealerPrice: 238.71, sellingPrice: 238.71, srp: 265.00, minStock: 15 },
  { id: 'SUP13-021', sku: 'SUP13-021', name: 'Selecta Supreme 1.3L DD-RR', category: 'SUPREME 1.3L', flavor: 'DD-RR', unit: 'Tub', dealerPrice: 238.71, sellingPrice: 238.71, srp: 265.00, minStock: 15 },

  // SUPREME 750ML (9)
  { id: 'SUP75-001', sku: 'SUP75-001', name: 'Selecta Supreme 750ml Almond Fudge', category: 'SUPREME 750ML', flavor: 'Almond Fudge', unit: 'Tub', dealerPrice: 142.31, sellingPrice: 142.31, srp: 160.00, minStock: 15 },
  { id: 'SUP75-002', sku: 'SUP75-002', name: 'Selecta Supreme 750ml Coffee Crumble', category: 'SUPREME 750ML', flavor: 'Coffee Crumble', unit: 'Tub', dealerPrice: 142.31, sellingPrice: 142.31, srp: 160.00, minStock: 15 },
  { id: 'SUP75-003', sku: 'SUP75-003', name: 'Selecta Supreme 750ml Cookies & Cream', category: 'SUPREME 750ML', flavor: 'Cookies & Cream', unit: 'Tub', dealerPrice: 142.31, sellingPrice: 142.31, srp: 160.00, minStock: 15 },
  { id: 'SUP75-004', sku: 'SUP75-004', name: 'Selecta Supreme 750ml Double Dutch', category: 'SUPREME 750ML', flavor: 'Double Dutch', unit: 'Tub', dealerPrice: 142.31, sellingPrice: 142.31, srp: 160.00, minStock: 15 },
  { id: 'SUP75-005', sku: 'SUP75-005', name: 'Selecta Supreme 750ml Rocky Road', category: 'SUPREME 750ML', flavor: 'Rocky Road', unit: 'Tub', dealerPrice: 142.31, sellingPrice: 142.31, srp: 160.00, minStock: 15 },
  { id: 'SUP75-006', sku: 'SUP75-006', name: 'Selecta Supreme 750ml Quezo Real', category: 'SUPREME 750ML', flavor: 'Quezo Real', unit: 'Tub', dealerPrice: 142.31, sellingPrice: 142.31, srp: 160.00, minStock: 15 },
  { id: 'SUP75-007', sku: 'SUP75-007', name: 'Selecta Supreme 750ml RR-CC', category: 'SUPREME 750ML', flavor: 'RR-CC', unit: 'Tub', dealerPrice: 142.31, sellingPrice: 142.31, srp: 160.00, minStock: 15 },
  { id: 'SUP75-008', sku: 'SUP75-008', name: 'Selecta Supreme 750ml DD-CC', category: 'SUPREME 750ML', flavor: 'DD-CC', unit: 'Tub', dealerPrice: 142.31, sellingPrice: 142.31, srp: 160.00, minStock: 15 },
  { id: 'SUP75-009', sku: 'SUP75-009', name: 'Selecta Supreme 750ml DD-RR', category: 'SUPREME 750ML', flavor: 'DD-RR', unit: 'Tub', dealerPrice: 142.31, sellingPrice: 142.31, srp: 160.00, minStock: 15 },

  // SUPREME 450ML (10)
  { id: 'SUP45-001', sku: 'SUP45-001', name: 'Selecta Supreme 450ml Vanilla', category: 'SUPREME 450ML', flavor: 'Vanilla', unit: 'Tub', dealerPrice: 96.40, sellingPrice: 96.40, srp: 110.00, minStock: 15 },
  { id: 'SUP45-002', sku: 'SUP45-002', name: 'Selecta Supreme 450ml Coffee Crumble', category: 'SUPREME 450ML', flavor: 'Coffee Crumble', unit: 'Tub', dealerPrice: 96.40, sellingPrice: 96.40, srp: 110.00, minStock: 15 },
  { id: 'SUP45-003', sku: 'SUP45-003', name: 'Selecta Supreme 450ml Cookies & Cream', category: 'SUPREME 450ML', flavor: 'Cookies & Cream', unit: 'Tub', dealerPrice: 96.40, sellingPrice: 96.40, srp: 110.00, minStock: 15 },
  { id: 'SUP45-004', sku: 'SUP45-004', name: 'Selecta Supreme 450ml Double Dutch', category: 'SUPREME 450ML', flavor: 'Double Dutch', unit: 'Tub', dealerPrice: 96.40, sellingPrice: 96.40, srp: 110.00, minStock: 15 },
  { id: 'SUP45-005', sku: 'SUP45-005', name: 'Selecta Supreme 450ml Rocky Road', category: 'SUPREME 450ML', flavor: 'Rocky Road', unit: 'Tub', dealerPrice: 96.40, sellingPrice: 96.40, srp: 110.00, minStock: 15 },
  { id: 'SUP45-006', sku: 'SUP45-006', name: 'Selecta Supreme 450ml Pistachio', category: 'SUPREME 450ML', flavor: 'Pistachio', unit: 'Tub', dealerPrice: 102.50, sellingPrice: 102.50, srp: 115.00, minStock: 15 },
  { id: 'SUP45-007', sku: 'SUP45-007', name: 'Selecta Supreme 450ml Avocado', category: 'SUPREME 450ML', flavor: 'Avocado', unit: 'Tub', dealerPrice: 102.50, sellingPrice: 102.50, srp: 115.00, minStock: 15 },
  { id: 'SUP45-008', sku: 'SUP45-008', name: 'Selecta Supreme 450ml Mana Choco', category: 'SUPREME 450ML', flavor: 'Mana Choco', unit: 'Tub', dealerPrice: 102.50, sellingPrice: 102.50, srp: 115.00, minStock: 15 },
  { id: 'SUP45-009', sku: 'SUP45-009', name: 'Selecta Supreme 450ml Hokaido', category: 'SUPREME 450ML', flavor: 'Hokaido', unit: 'Tub', dealerPrice: 102.50, sellingPrice: 102.50, srp: 115.00, minStock: 15 },
  { id: 'SUP45-010', sku: 'SUP45-010', name: 'Selecta Supreme 450ml Caramel', category: 'SUPREME 450ML', flavor: 'Caramel', unit: 'Tub', dealerPrice: 102.50, sellingPrice: 102.50, srp: 115.00, minStock: 15 },

  // BIRTHDAY ESP 1.3L (4)
  { id: 'BTH13-001', sku: 'BTH13-001', name: 'Selecta Birthday Esp 1.3L Cookies & Cream', category: 'BIRTHDAY ESP 1.3L', flavor: 'Cookies & Cream', unit: 'Tub', dealerPrice: 238.71, sellingPrice: 238.71, srp: 265.00, minStock: 15 },
  { id: 'BTH13-002', sku: 'BTH13-002', name: 'Selecta Birthday Esp 1.3L Choco Berry Fudge', category: 'BIRTHDAY ESP 1.3L', flavor: 'Choco Berry Fudge', unit: 'Tub', dealerPrice: 238.71, sellingPrice: 238.71, srp: 265.00, minStock: 15 },
  { id: 'BTH13-003', sku: 'BTH13-003', name: 'Selecta Birthday Esp 1.3L Ube Cake Mango Float', category: 'BIRTHDAY ESP 1.3L', flavor: 'Ube Cake Mango Float', unit: 'Tub', dealerPrice: 238.71, sellingPrice: 238.71, srp: 265.00, minStock: 15 },
  { id: 'BTH13-004', sku: 'BTH13-004', name: 'Selecta Birthday Esp 1.3L RR-CC', category: 'BIRTHDAY ESP 1.3L', flavor: 'RR-CC', unit: 'Tub', dealerPrice: 238.71, sellingPrice: 238.71, srp: 265.00, minStock: 15 },

  // BIRTHDAY 3N1 700ML (3)
  { id: 'BTH70-001', sku: 'BTH70-001', name: 'Selecta Birthday 3N1 700ml CKU', category: 'BIRTHDAY 3N1 700ML', flavor: 'CKU', unit: 'Tub', dealerPrice: 90.90, sellingPrice: 90.90, srp: 105.00, minStock: 15 },
  { id: 'BTH70-002', sku: 'BTH70-002', name: 'Selecta Birthday 3N1 700ml CVS', category: 'BIRTHDAY 3N1 700ML', flavor: 'CVS', unit: 'Tub', dealerPrice: 90.90, sellingPrice: 90.90, srp: 105.00, minStock: 15 },
  { id: 'BTH70-003', sku: 'BTH70-003', name: 'Selecta Birthday 3N1 700ml UMA', category: 'BIRTHDAY 3N1 700ML', flavor: 'UMA', unit: 'Tub', dealerPrice: 90.90, sellingPrice: 90.90, srp: 105.00, minStock: 15 },

  // BIRTHDAY 3N1 +1 1.25L (3)
  { id: 'BTH125-001', sku: 'BTH125-001', name: 'Selecta Birthday 3N1 +1 1.25L CKUM', category: 'BIRTHDAY 3N1 +1 1.25L', flavor: 'CKUM', unit: 'Tub', dealerPrice: 158.00, sellingPrice: 158.00, srp: 180.00, minStock: 15 },
  { id: 'BTH125-002', sku: 'BTH125-002', name: 'Selecta Birthday 3N1 +1 1.25L CVSU', category: 'BIRTHDAY 3N1 +1 1.25L', flavor: 'CVSU', unit: 'Tub', dealerPrice: 158.00, sellingPrice: 158.00, srp: 180.00, minStock: 15 },
  { id: 'BTH125-003', sku: 'BTH125-003', name: 'Selecta Birthday 3N1 +1 1.25L UMAS', category: 'BIRTHDAY 3N1 +1 1.25L', flavor: 'UMAS', unit: 'Tub', dealerPrice: 158.00, sellingPrice: 158.00, srp: 180.00, minStock: 15 },

  // BIRTHDAY 400ML (2)
  { id: 'BTH40-001', sku: 'BTH40-001', name: 'Selecta Birthday 400ml Chocolate', category: 'BIRTHDAY 400ML', flavor: 'Chocolate', unit: 'Tub', dealerPrice: 55.10, sellingPrice: 55.10, srp: 65.00, minStock: 15 },
  { id: 'BTH40-002', sku: 'BTH40-002', name: 'Selecta Birthday 400ml Ube', category: 'BIRTHDAY 400ML', flavor: 'Ube', unit: 'Tub', dealerPrice: 55.10, sellingPrice: 55.10, srp: 65.00, minStock: 15 },

  // CLASSIC / 2IN1 (6)
  { id: 'CLS-001', sku: 'CLS-001', name: 'Selecta Classic Chocolate', category: 'CLASSIC / 2IN1', flavor: 'Chocolate', unit: 'Tub', dealerPrice: 389.91, sellingPrice: 389.91, srp: 425.00, minStock: 15 },
  { id: 'CLS-002', sku: 'CLS-002', name: 'Selecta Classic Strawberry', category: 'CLASSIC / 2IN1', flavor: 'Strawberry', unit: 'Tub', dealerPrice: 389.91, sellingPrice: 389.91, srp: 425.00, minStock: 15 },
  { id: 'CLS-003', sku: 'CLS-003', name: 'Selecta Classic Ube', category: 'CLASSIC / 2IN1', flavor: 'Ube', unit: 'Tub', dealerPrice: 389.91, sellingPrice: 389.91, srp: 425.00, minStock: 15 },
  { id: 'CLS-004', sku: 'CLS-004', name: 'Selecta Classic Mango', category: 'CLASSIC / 2IN1', flavor: 'Mango', unit: 'Tub', dealerPrice: 389.91, sellingPrice: 389.91, srp: 425.00, minStock: 15 },
  { id: 'CLS-005', sku: 'CLS-005', name: 'Selecta Classic Vanilla', category: 'CLASSIC / 2IN1', flavor: 'Vanilla', unit: 'Tub', dealerPrice: 389.91, sellingPrice: 389.91, srp: 425.00, minStock: 15 },
  { id: 'CLS-006', sku: 'CLS-006', name: 'Selecta Classic Macapuno', category: 'CLASSIC / 2IN1', flavor: 'Macapuno', unit: 'Tub', dealerPrice: 441.47, sellingPrice: 441.47, srp: 480.00, minStock: 15 },

  // MAGNUM (3)
  { id: 'MAG-001', sku: 'MAG-001', name: 'Selecta Magnum Classic Box', category: 'MAGNUM', flavor: 'Classic', unit: 'Box', dealerPrice: 1651.96, sellingPrice: 1651.96, srp: 1800.00, minStock: 15 },
  { id: 'MAG-002', sku: 'MAG-002', name: 'Selecta Magnum Cookies & Cream Box', category: 'MAGNUM', flavor: 'Cookies & Cream', unit: 'Box', dealerPrice: 1651.96, sellingPrice: 1651.96, srp: 1800.00, minStock: 15 },
  { id: 'MAG-003', sku: 'MAG-003', name: 'Selecta Magnum Almond Box', category: 'MAGNUM', flavor: 'Almond', unit: 'Box', dealerPrice: 1651.96, sellingPrice: 1651.96, srp: 1800.00, minStock: 15 },

  // HERSHEYS 1.3L (3)
  { id: 'HER-001', sku: 'HER-001', name: "Selecta Hershey's 1.3L Milk Choco Alm", category: 'HERSHEYS 1.3L', flavor: 'Milk Choco Alm', unit: 'Tub', dealerPrice: 321.40, sellingPrice: 321.40, srp: 355.00, minStock: 15 },
  { id: 'HER-002', sku: 'HER-002', name: "Selecta Hershey's 1.3L Cookies & Cream", category: 'HERSHEYS 1.3L', flavor: 'Cookies & Cream', unit: 'Tub', dealerPrice: 321.40, sellingPrice: 321.40, srp: 355.00, minStock: 15 },
  { id: 'HER-003', sku: 'HER-003', name: "Selecta Hershey's 1.3L Cookies & Choco", category: 'HERSHEYS 1.3L', flavor: 'Cookies & Choco', unit: 'Tub', dealerPrice: 321.40, sellingPrice: 321.40, srp: 355.00, minStock: 15 },
];
