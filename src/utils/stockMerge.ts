import * as XLSX from 'xlsx';
import {ParsedStockReport, StockItem} from '../types/stock';
import {parseCsvRows, parseStockReportCsv} from './csvParser';
import {calculateTotalUnits} from './stockMath';

export interface MergeSampleRow {
  productName: string;
  batchCode: string;
  pkm: string;
  oldUnits: number;
  newUnits: number;
  status: 'UPDATED' | 'ADDED';
}

export interface MergeStockResult {
  mergedReport: ParsedStockReport;
  updatedCount: number;
  addedCount: number;
  skippedCount: number;
  totalIncoming: number;
  samples: MergeSampleRow[];
}

function toNumber(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (val === null || val === undefined) return 0;
  const cleaned = String(val).replace(/,/g, '').replace(/₹/g, '').trim();
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function normHeader(h: unknown): string {
  return String(h ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function getProductBatchPkmKey(
  productName: string,
  batchCode: string,
  pkm: string,
): string {
  const name = productName.trim().toUpperCase().replace(/\s+/g, ' ');
  const batch = batchCode.trim().toUpperCase().replace(/\s+/g, ' ');
  const pkmClean = pkm.trim().toUpperCase().replace(/\s+/g, ' ');
  return `${name}||${batch}||${pkmClean}`;
}

export function buildRawCellsFromItem(item: StockItem): string[] {
  return [
    item.srNo || '',
    item.division || '',
    item.basepackCode || '',
    item.sku7 || '',
    item.productName || '',
    item.hsnNumber || '',
    item.hsnDescription || '',
    item.location || '',
    item.pkm || '',
    item.batchCode || '',
    item.expiryMonth || '',
    item.expiryDate || '',
    item.daysToExpire || '',
    String(item.upc ?? 0),
    String(item.units ?? 0),
    item.stocksInDays || '',
    item.purRate.toFixed(2),
    item.purRateTax.toFixed(2),
    item.cgst.toFixed(2),
    item.sgst.toFixed(2),
    item.tur.toFixed(2),
    item.mrp.toFixed(2),
    item.curStkValue.toFixed(2),
    String(item.tonnage ?? 0),
  ];
}

function parseFlexibleRows(rows: string[][], fileName: string): ParsedStockReport {
  // Check if standard 24-column report header is present
  const stdHeaderIdx = rows.findIndex(
    (r) =>
      normHeader(r[0]) === 'srno' ||
      (normHeader(r[1]) === 'division' && normHeader(r[4]) === 'productname'),
  );
  if (stdHeaderIdx >= 0) {
    const csvSafeText = rows
      .map((r) =>
        r
          .map((cell) => {
            const s = String(cell ?? '');
            return s.includes(',') || s.includes('"') || s.includes('\n')
              ? `"${s.replace(/"/g, '""')}"`
              : s;
          })
          .join(','),
      )
      .join('\n');
    return parseStockReportCsv(csvSafeText, fileName);
  }

  // Otherwise locate flexible header row containing Product Name + (Units / Qty / Stock / Case)
  let headerIdx = -1;
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const normalized = rows[i].map(normHeader);
    const hasProduct = normalized.some((h) =>
      ['productname', 'product', 'itemname', 'skuname', 'materialdescription', 'description'].includes(h),
    );
    const hasQty = normalized.some((h) =>
      [
        'units',
        'unit',
        'newunits',
        'newunit',
        'qty',
        'quantity',
        'stock',
        'closingstock',
        'closingunits',
        'balance',
        'pcs',
        'psc',
        'case',
        'cases',
      ].includes(h),
    );
    if (hasProduct && hasQty) {
      headerIdx = i;
      break;
    }
  }

  if (headerIdx === -1) {
    // Fallback: look for any row that has a product header at all
    headerIdx = rows.findIndex((r) =>
      r.some((c) => ['productname', 'product', 'itemname'].includes(normHeader(c))),
    );
  }
  if (headerIdx === -1) {
    throw new Error(
      'File me "Product Name", "Batch Code", "PKM", aur "Units" columns nahi mile.',
    );
  }

  const headerRow = rows[headerIdx].map(normHeader);
  const findCol = (aliases: string[]): number =>
    headerRow.findIndex((h) => aliases.includes(h));

  const idxSr = findCol(['srno', 'sr', 'sno']);
  const idxDiv = findCol(['division', 'div', 'category', 'cat']);
  const idxBasepack = findCol(['basepackcode', 'basepack', 'bpcode']);
  const idxSku = findCol(['sku7', 'sku', 'itemcode', 'code', 'productcode']);
  const idxName = findCol([
    'productname',
    'product',
    'itemname',
    'skuname',
    'materialdescription',
    'description',
  ]);
  const idxHsn = findCol(['hsnnumber', 'hsn', 'hsncode']);
  const idxHsnDesc = findCol(['hsndescription', 'hsndesc']);
  const idxLoc = findCol(['location', 'godown', 'godownlocation', 'warehouse', 'wh']);
  const idxPkm = findCol(['pkm', 'pack', 'packing', 'packsize']);
  const idxBatch = findCol(['batchcode', 'bachcode', 'batch', 'batchno', 'lotno', 'lot']);
  const idxExpMonth = findCol(['expirymonth', 'expmonth']);
  const idxExpDate = findCol(['expirydate', 'expdate', 'expiry']);
  const idxDaysExp = findCol(['daystoexpire', 'expdays']);
  const idxUpc = findCol(['upc', 'pkd', 'caseqty', 'pcscase', 'pcspercase', 'boxqty']);
  const idxUnits = findCol([
    'units',
    'unit',
    'newunits',
    'newunit',
    'qty',
    'quantity',
    'stock',
    'closingstock',
    'closingunits',
    'balance',
    'totalunits',
  ]);
  const idxCase = findCol(['case', 'cases', 'box', 'boxes']);
  const idxPsc = findCol(['psc', 'pcs', 'loose', 'loosepcs']);
  const idxStockDays = findCol(['stocksindays', 'stockindays']);
  const idxPurRate = findCol(['purrate', 'purchaserate', 'prate', 'cost', 'rate']);
  const idxPurRateTax = findCol(['purratetax', 'purratetaxincl']);
  const idxCgst = findCol(['cgst']);
  const idxSgst = findCol(['sgst']);
  const idxTur = findCol(['tur']);
  const idxMrp = findCol(['mrp']);
  const idxCurVal = findCol(['curstkvalue', 'stockvalue', 'value', 'curstkval']);
  const idxTonnage = findCol(['tonnage', 'weight']);

  const items: StockItem[] = [];
  const seenKeys = new Map<string, number>();

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const cells = rows[i];
    if (!cells || cells.every((c) => !String(c ?? '').trim())) continue;
    const joinedLower = cells.join(' ').toLowerCase();
    if (joinedLower.includes('grand total')) continue;

    const productName = idxName >= 0 ? String(cells[idxName] ?? '').trim() : '';
    if (!productName) continue;

    const srNo = idxSr >= 0 ? String(cells[idxSr] ?? '').trim() : String(items.length + 1);
    const division = idxDiv >= 0 ? String(cells[idxDiv] ?? '').trim() || 'GENERAL' : 'GENERAL';
    const basepackCode = idxBasepack >= 0 ? String(cells[idxBasepack] ?? '').trim() : '';
    const sku7 = idxSku >= 0 ? String(cells[idxSku] ?? '').trim() : '';
    const location = idxLoc >= 0 ? String(cells[idxLoc] ?? '').trim() || 'MAIN GODOWN' : 'MAIN GODOWN';
    const pkm = idxPkm >= 0 ? String(cells[idxPkm] ?? '').trim() : '';
    const batchCode = idxBatch >= 0 ? String(cells[idxBatch] ?? '').trim() : '';

    const rawUpc = idxUpc >= 0 ? toNumber(cells[idxUpc]) : 1;
    const upc = rawUpc > 0 ? rawUpc : 1;

    let units = 0;
    if (idxUnits >= 0) {
      units = toNumber(cells[idxUnits]);
    } else if (idxCase >= 0 || idxPsc >= 0) {
      const c = idxCase >= 0 ? toNumber(cells[idxCase]) : 0;
      const p = idxPsc >= 0 ? toNumber(cells[idxPsc]) : 0;
      units = calculateTotalUnits(c, p, upc);
    }

    const purRate = idxPurRate >= 0 ? toNumber(cells[idxPurRate]) : 0;
    const mrp = idxMrp >= 0 ? toNumber(cells[idxMrp]) : 0;
    const curStkValue =
      idxCurVal >= 0 && toNumber(cells[idxCurVal]) > 0
        ? toNumber(cells[idxCurVal])
        : Number((units * purRate).toFixed(2));

    const baseKey =
      [sku7 || productName, batchCode, location, pkm].map((s) => s.trim()).join('|') ||
      `SR-${srNo}`;
    const count = (seenKeys.get(baseKey) ?? 0) + 1;
    seenKeys.set(baseKey, count);
    const id = count === 1 ? baseKey : `${baseKey}#${count}`;

    const item: StockItem = {
      id,
      srNo,
      division,
      basepackCode,
      sku7,
      productName,
      hsnNumber: idxHsn >= 0 ? String(cells[idxHsn] ?? '').trim() : '',
      hsnDescription: idxHsnDesc >= 0 ? String(cells[idxHsnDesc] ?? '').trim() : '',
      location,
      pkm,
      batchCode,
      expiryMonth: idxExpMonth >= 0 ? String(cells[idxExpMonth] ?? '').trim() : '',
      expiryDate: idxExpDate >= 0 ? String(cells[idxExpDate] ?? '').trim() : '',
      daysToExpire: idxDaysExp >= 0 ? String(cells[idxDaysExp] ?? '').trim() : '',
      upc,
      units,
      stocksInDays: idxStockDays >= 0 ? String(cells[idxStockDays] ?? '').trim() : '',
      purRate,
      purRateTax: idxPurRateTax >= 0 ? toNumber(cells[idxPurRateTax]) : purRate,
      cgst: idxCgst >= 0 ? toNumber(cells[idxCgst]) : 0,
      sgst: idxSgst >= 0 ? toNumber(cells[idxSgst]) : 0,
      tur: idxTur >= 0 ? toNumber(cells[idxTur]) : 0,
      mrp,
      curStkValue,
      tonnage: idxTonnage >= 0 ? toNumber(cells[idxTonnage]) : 0,
      rawCells: [],
    };
    item.rawCells = buildRawCellsFromItem(item);
    items.push(item);
  }

  return {
    metadataRows: [],
    headers: [],
    items,
    grandTotalRow: [],
    fileName,
    loadedAt: new Date().toISOString(),
  };
}

export async function parseUploadedStockFile(file: File): Promise<ParsedStockReport> {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.csv') || file.type.includes('csv')) {
    const text = await file.text();
    const rows = parseCsvRows(text);
    return parseFlexibleRows(rows, file.name);
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, {type: 'array'});
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('Uploaded Excel file me koi sheet nahi mili.');
  }
  const worksheet = workbook.Sheets[firstSheetName];
  const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    defval: '',
    raw: false,
  });
  const stringRows: string[][] = rawMatrix.map((row) =>
    Array.isArray(row) ? row.map((cell) => String(cell ?? '').trim()) : [],
  );
  return parseFlexibleRows(stringRows, file.name);
}

/**
 * Merges uploaded stock file rows into the current report strictly matching
 * by (Product Name + Batch Code + PKM):
 * - Existing match => updates report units (and stock value), preserving ID/Box No/Live Stock
 * - Missing product => appends as a new StockItem
 */
export function mergeUploadedStockWithReport(
  currentReport: ParsedStockReport,
  uploaded: ParsedStockReport,
): MergeStockResult {
  const mergedItems: StockItem[] = currentReport.items.map((item) => ({
    ...item,
    rawCells: item.rawCells.length > 0 ? [...item.rawCells] : buildRawCellsFromItem(item),
  }));

  // Index existing items by (Product Name + Batch Code + PKM)
  const keyToIndices = new Map<string, number[]>();
  const usedIds = new Set<string>();
  mergedItems.forEach((item, idx) => {
    usedIds.add(item.id);
    const key = getProductBatchPkmKey(item.productName, item.batchCode, item.pkm);
    const list = keyToIndices.get(key) ?? [];
    list.push(idx);
    keyToIndices.set(key, list);
  });

  let updatedCount = 0;
  let addedCount = 0;
  let skippedCount = 0;
  const samples: MergeSampleRow[] = [];

  for (const incoming of uploaded.items) {
    if (!incoming.productName.trim()) {
      skippedCount++;
      continue;
    }

    const key = getProductBatchPkmKey(
      incoming.productName,
      incoming.batchCode,
      incoming.pkm,
    );
    const matchingIndices = keyToIndices.get(key);

    if (matchingIndices && matchingIndices.length > 0) {
      // If multiple locations share same Product+Batch+PKM, narrow by location if available
      let targetIdx = matchingIndices[0];
      if (matchingIndices.length > 1 && incoming.location) {
        const locNorm = incoming.location.trim().toUpperCase();
        const locMatch = matchingIndices.find(
          (idx) => mergedItems[idx].location.trim().toUpperCase() === locNorm,
        );
        if (locMatch !== undefined) {
          targetIdx = locMatch;
        }
      }

      const existing = mergedItems[targetIdx];
      const oldUnits = existing.units;
      const newUnits = incoming.units;
      const effectivePurRate =
        existing.purRate > 0 ? existing.purRate : incoming.purRate;
      const newCurStkValue =
        effectivePurRate > 0
          ? Number((newUnits * effectivePurRate).toFixed(2))
          : incoming.curStkValue;

      const updatedRaw =
        existing.rawCells.length >= 24
          ? [...existing.rawCells]
          : buildRawCellsFromItem(existing);
      updatedRaw[14] = String(newUnits);
      updatedRaw[22] = newCurStkValue.toFixed(2);
      if (incoming.mrp > 0 && existing.mrp <= 0) {
        updatedRaw[21] = incoming.mrp.toFixed(2);
      }

      mergedItems[targetIdx] = {
        ...existing,
        units: newUnits,
        upc: existing.upc > 0 ? existing.upc : incoming.upc || 1,
        mrp: existing.mrp > 0 ? existing.mrp : incoming.mrp,
        purRate: effectivePurRate,
        curStkValue: newCurStkValue,
        rawCells: updatedRaw,
      };
      updatedCount++;

      if (samples.length < 40) {
        samples.push({
          productName: existing.productName,
          batchCode: existing.batchCode,
          pkm: existing.pkm,
          oldUnits,
          newUnits,
          status: 'UPDATED',
        });
      }
    } else {
      // New product not in existing list -> add it
      const nextSr = String(mergedItems.length + 1);
      let newId = incoming.id || `NEW-${nextSr}`;
      let suffix = 2;
      while (usedIds.has(newId)) {
        newId = `${incoming.id || 'NEW'}-${suffix++}`;
      }
      usedIds.add(newId);

      const addedItem: StockItem = {
        ...incoming,
        id: newId,
        srNo: incoming.srNo || nextSr,
        division: incoming.division || 'GENERAL',
        location: incoming.location || 'MAIN GODOWN',
        upc: incoming.upc > 0 ? incoming.upc : 1,
        rawCells: [],
      };
      addedItem.rawCells = buildRawCellsFromItem(addedItem);

      const newIdx = mergedItems.length;
      mergedItems.push(addedItem);
      keyToIndices.set(key, [newIdx]);
      addedCount++;

      if (samples.length < 40) {
        samples.push({
          productName: addedItem.productName,
          batchCode: addedItem.batchCode,
          pkm: addedItem.pkm,
          oldUnits: 0,
          newUnits: addedItem.units,
          status: 'ADDED',
        });
      }
    }
  }

  // Recompute grand total row dynamically
  const totalUnits = mergedItems.reduce((sum, it) => sum + (it.units || 0), 0);
  const totalCurVal = mergedItems.reduce((sum, it) => sum + (it.curStkValue || 0), 0);
  const nextGrandTotal = new Array(24).fill('');
  nextGrandTotal[0] = 'Grand Total in Units';
  nextGrandTotal[14] = String(totalUnits);
  nextGrandTotal[22] = totalCurVal.toFixed(2);

  const mergedReport: ParsedStockReport = {
    ...currentReport,
    items: mergedItems,
    grandTotalRow: nextGrandTotal,
    fileName: uploaded.fileName || currentReport.fileName,
    loadedAt: new Date().toISOString(),
  };

  return {
    mergedReport,
    updatedCount,
    addedCount,
    skippedCount,
    totalIncoming: uploaded.items.length,
    samples,
  };
}
