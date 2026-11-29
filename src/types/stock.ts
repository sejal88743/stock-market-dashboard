export interface StockItem {
  id: string;
  srNo: string;
  division: string;
  basepackCode: string;
  sku7: string;
  productName: string;
  hsnNumber: string;
  hsnDescription: string;
  location: string;
  pkm: string;
  batchCode: string;
  expiryMonth: string;
  expiryDate: string;
  daysToExpire: string;
  upc: number;
  units: number;
  stocksInDays: string;
  purRate: number;
  purRateTax: number;
  cgst: number;
  sgst: number;
  tur: number;
  mrp: number;
  curStkValue: number;
  tonnage: number;
  rawCells: string[];
}

export interface ParsedStockReport {
  metadataRows: string[][];
  headers: string[];
  items: StockItem[];
  grandTotalRow: string[];
  fileName: string;
  loadedAt: string;
}

export interface LiveStockEntry {
  itemId: string;
  compositeKey?: string;
  boxNo: number;
  liveCase: number;
  livePsc: number;
  liveUnits: number;
  updatedAt: string;
}

export interface BarcodeMapping {
  barcode: string;
  itemId: string;
  sku7: string;
  basepackCode: string;
  productName: string;
  imageDataUrl: string;
  savedAt: string;
}

export interface CasePscBreakdown {
  cases: number;
  psc: number;
}
