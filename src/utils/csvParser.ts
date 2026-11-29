import {ParsedStockReport, StockItem} from '../types/stock';

/**
 * RFC-4180 compliant CSV parser handling quoted fields with commas and CRLF/LF newlines.
 */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') {
        i++;
      }
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }

  return rows;
}

function toNumber(val: string | undefined): number {
  if (!val) return 0;
  const cleaned = val.replace(/,/g, '').trim();
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

export function parseStockReportCsv(csvText: string, fileName = 'stock_reports.csv'): ParsedStockReport {
  const allRows = parseCsvRows(csvText).filter((r) => r.length > 0 && !(r.length === 1 && r[0] === ''));
  // Find the header row (row 18 in the standard report, right after first 17 rows)
  let headerIdx = allRows.findIndex(
    (r) => r[0]?.toLowerCase() === 'sr no' || (r[1]?.toLowerCase() === 'division' && r[4]?.toLowerCase() === 'product name'),
  );
  if (headerIdx === -1) {
    headerIdx = Math.min(17, Math.max(0, allRows.length - 1));
  }

  // Re-parse preserving blank metadata rows up to header from raw lines so first 17 rows match CSV layout
  const rawAllRows = parseCsvRows(csvText);
  const rawHeaderIdx = rawAllRows.findIndex(
    (r) => r[0]?.toLowerCase() === 'sr no' || (r[1]?.toLowerCase() === 'division' && r[4]?.toLowerCase() === 'product name'),
  );
  const effectiveHeaderIdx = rawHeaderIdx >= 0 ? rawHeaderIdx : 17;

  const metadataRows = rawAllRows.slice(0, effectiveHeaderIdx);
  const headers = rawAllRows[effectiveHeaderIdx] || [];
  const bodyRows = rawAllRows.slice(effectiveHeaderIdx + 1);

  let grandTotalRow: string[] = [];
  const items: StockItem[] = [];
  const seenKeys = new Map<string, number>();

  for (const cells of bodyRows) {
    if (cells.length === 0 || (cells.length === 1 && cells[0] === '')) {
      continue;
    }
    const joinedLower = cells.join(' ').toLowerCase();
    if (joinedLower.includes('grand total')) {
      grandTotalRow = cells;
      continue;
    }
    const srNo = cells[0] ?? '';
    const productName = cells[4] ?? '';
    if (!srNo && !productName) {
      continue;
    }

    const division = cells[1] ?? '';
    const basepackCode = cells[2] ?? '';
    const sku7 = cells[3] ?? '';
    const location = cells[7] ?? '';
    const pkm = cells[8] ?? '';
    const batchCode = cells[9] ?? '';

    const baseKey = [sku7, batchCode, location, pkm].map((s) => s.trim()).join('|') || `SR-${srNo}`;
    const count = (seenKeys.get(baseKey) ?? 0) + 1;
    seenKeys.set(baseKey, count);
    const id = count === 1 ? baseKey : `${baseKey}#${count}`;

    items.push({
      id,
      srNo,
      division,
      basepackCode,
      sku7,
      productName,
      hsnNumber: cells[5] ?? '',
      hsnDescription: cells[6] ?? '',
      location,
      pkm,
      batchCode,
      expiryMonth: cells[10] ?? '',
      expiryDate: cells[11] ?? '',
      daysToExpire: cells[12] ?? '',
      upc: toNumber(cells[13]),
      units: toNumber(cells[14]),
      stocksInDays: cells[15] ?? '',
      purRate: toNumber(cells[16]),
      purRateTax: toNumber(cells[17]),
      cgst: toNumber(cells[18]),
      sgst: toNumber(cells[19]),
      tur: toNumber(cells[20]),
      mrp: toNumber(cells[21]),
      curStkValue: toNumber(cells[22]),
      tonnage: toNumber(cells[23]),
      rawCells: cells,
    });
  }

  return {
    metadataRows,
    headers,
    items,
    grandTotalRow,
    fileName,
    loadedAt: new Date().toISOString(),
  };
}
