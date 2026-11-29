import {LiveStockEntry, StockItem} from '../types/stock';

/**
 * Unique identity based on Product Name + PKD(UPC)/PKM + Batch Code
 * so products with the same Product Name but different PKD or Batch Code
 * never collide or overwrite each other's Packing/Box No.
 */
export function getProductPackingKey(item: StockItem): string {
  const name = item.productName.trim().toUpperCase();
  const pkd = String(item.upc).trim();
  const pkm = item.pkm.trim().toUpperCase();
  const batch = item.batchCode.trim().toUpperCase();
  return `${name}||${pkd}||${pkm}||${batch}`;
}

export function findExistingEntryForItem(
  item: StockItem,
  liveEntries: Record<string, LiveStockEntry>,
): LiveStockEntry | undefined {
  if (liveEntries[item.id]) {
    return liveEntries[item.id];
  }
  const key = getProductPackingKey(item);
  return Object.values(liveEntries).find(
    (entry) => entry.compositeKey === key,
  );
}

/**
 * Finds the preserved Box/Packing No (1..1000) for an already-saved
 * (Product Name + PKD/UPC + PKM + Batch Code), or assigns the next
 * unused number between 1 and 1000 for a 1st-time save.
 */
export function resolveBoxNoForItem(
  item: StockItem,
  liveEntries: Record<string, LiveStockEntry>,
): {boxNo: number; isExisting: boolean} {
  const existing = findExistingEntryForItem(item, liveEntries);
  if (existing && Number.isFinite(existing.boxNo) && existing.boxNo >= 1) {
    return {boxNo: existing.boxNo, isExisting: true};
  }

  const used = new Set<number>();
  for (const entry of Object.values(liveEntries)) {
    if (Number.isFinite(entry.boxNo) && entry.boxNo >= 1 && entry.boxNo <= 1000) {
      used.add(entry.boxNo);
    }
  }

  for (let n = 1; n <= 1000; n++) {
    if (!used.has(n)) {
      return {boxNo: n, isExisting: false};
    }
  }

  return {boxNo: 1, isExisting: false};
}
