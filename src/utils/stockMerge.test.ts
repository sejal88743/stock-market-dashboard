import {describe, expect, test} from 'bun:test';
import {ParsedStockReport, StockItem} from '../types/stock';
import {mergeUploadedStockWithReport} from './stockMerge';

function makeItem(id: string, units: number): StockItem {
  return {
    id,
    srNo: '1',
    division: 'GENERAL',
    basepackCode: 'BP-1',
    sku7: 'SKU-1',
    productName: 'Sample Product',
    hsnNumber: '',
    hsnDescription: '',
    location: 'MAIN GODOWN',
    pkm: '12 PCS',
    batchCode: 'BATCH-1',
    expiryMonth: '',
    expiryDate: '',
    daysToExpire: '',
    upc: 12,
    units,
    stocksInDays: '',
    purRate: 2,
    purRateTax: 2,
    cgst: 0,
    sgst: 0,
    tur: 0,
    mrp: 3,
    curStkValue: units * 2,
    tonnage: 0,
    rawCells: [],
  };
}

function makeReport(item: StockItem): ParsedStockReport {
  return {
    metadataRows: [],
    headers: [],
    items: [item],
    grandTotalRow: [],
    fileName: 'stock.csv',
    loadedAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('stock import unit replacement', () => {
  test('matches product name, batch code, and PKM, then replaces units with uploaded value', () => {
    const current = makeReport(makeItem('existing-row', 8));
    const upload = makeReport(makeItem('uploaded-row', 21));

    const result = mergeUploadedStockWithReport(current, upload);

    expect(result.updatedCount).toBe(1);
    expect(result.addedCount).toBe(0);
    expect(result.mergedReport.items[0]?.units).toBe(21);
  });
});