import {supabase} from '../integrations/supabase/client';
import type {Tables, TablesInsert} from '../integrations/supabase/types';
import {BarcodeMapping, LiveStockEntry, ParsedStockReport, StockItem} from '../types/stock';
import {buildRawCellsFromItem, getProductBatchPkmKey} from '../utils/stockMerge';

type StockItemRow = Tables<'stock_items'>;
type LiveEntryRow = Tables<'stock_live_entries'>;
type BarcodeRow = Tables<'stock_barcode_mappings'>;

const PAGE_SIZE = 500;
const WRITE_BATCH_SIZE = 150;

function asString(value: unknown): string {
  return typeof value === 'string' ? value : String(value ?? '');
}

function asNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map((cell) => asString(cell)) : [];
}

function toStockItem(row: StockItemRow): StockItem {
  const item: StockItem = {
    id: row.id,
    srNo: row.sr_no,
    division: row.division,
    basepackCode: row.basepack_code,
    sku7: row.sku7,
    productName: row.product_name,
    hsnNumber: row.hsn_number,
    hsnDescription: row.hsn_description,
    location: row.location,
    pkm: row.pkm,
    batchCode: row.batch_code,
    expiryMonth: row.expiry_month,
    expiryDate: row.expiry_date,
    daysToExpire: row.days_to_expire,
    upc: asNumber(row.upc),
    units: asNumber(row.units),
    stocksInDays: row.stocks_in_days,
    purRate: asNumber(row.pur_rate),
    purRateTax: asNumber(row.pur_rate_tax),
    cgst: asNumber(row.cgst),
    sgst: asNumber(row.sgst),
    tur: asNumber(row.tur),
    mrp: asNumber(row.mrp),
    curStkValue: asNumber(row.cur_stk_value),
    tonnage: asNumber(row.tonnage),
    rawCells: asStringArray(row.raw_cells),
  };
  if (item.rawCells.length === 0) item.rawCells = buildRawCellsFromItem(item);
  return item;
}

function toInsertRow(item: StockItem): TablesInsert<'stock_items'> {
  return {
    ...(isUuid(item.id) ? {id: item.id} : {}),
    identity_key: getProductBatchPkmKey(item.productName, item.batchCode, item.pkm),
    sr_no: item.srNo,
    product_name: item.productName,
    batch_code: item.batchCode,
    pkm: item.pkm,
    division: item.division,
    basepack_code: item.basepackCode,
    sku7: item.sku7,
    hsn_number: item.hsnNumber,
    hsn_description: item.hsnDescription,
    location: item.location,
    expiry_month: item.expiryMonth,
    expiry_date: item.expiryDate,
    days_to_expire: item.daysToExpire,
    upc: asNumber(item.upc),
    units: asNumber(item.units),
    stocks_in_days: item.stocksInDays,
    pur_rate: asNumber(item.purRate),
    pur_rate_tax: asNumber(item.purRateTax),
    cgst: asNumber(item.cgst),
    sgst: asNumber(item.sgst),
    tur: asNumber(item.tur),
    mrp: asNumber(item.mrp),
    cur_stk_value: asNumber(item.curStkValue),
    tonnage: asNumber(item.tonnage),
    raw_cells: item.rawCells.length > 0 ? item.rawCells : buildRawCellsFromItem(item),
    updated_at: new Date().toISOString(),
  };
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

async function fetchAllStockItems(): Promise<StockItemRow[]> {
  const rows: StockItemRow[] = [];
  for (let start = 0; ; start += PAGE_SIZE) {
    const {data, error} = await supabase
      .from('stock_items')
      .select('*')
      .order('created_at', {ascending: true})
      .range(start, start + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

async function fetchAllLiveEntries(): Promise<LiveEntryRow[]> {
  const rows: LiveEntryRow[] = [];
  for (let start = 0; ; start += PAGE_SIZE) {
    const {data, error} = await supabase
      .from('stock_live_entries')
      .select('*')
      .order('updated_at', {ascending: false})
      .range(start, start + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

async function fetchAllBarcodeMappings(): Promise<BarcodeRow[]> {
  const rows: BarcodeRow[] = [];
  for (let start = 0; ; start += PAGE_SIZE) {
    const {data, error} = await supabase
      .from('stock_barcode_mappings')
      .select('*')
      .order('saved_at', {ascending: false})
      .range(start, start + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

export interface CloudStockSnapshot {
  items: StockItem[];
  liveEntries: Record<string, LiveStockEntry>;
  barcodeMappings: Record<string, BarcodeMapping>;
}

export async function loadCloudStockSnapshot(): Promise<CloudStockSnapshot> {
  const [stockRows, liveRows, barcodeRows] = await Promise.all([
    fetchAllStockItems(),
    fetchAllLiveEntries(),
    fetchAllBarcodeMappings(),
  ]);

  const liveEntries: Record<string, LiveStockEntry> = {};
  for (const row of liveRows) {
    liveEntries[row.item_id] = {
      itemId: row.item_id,
      boxNo: asNumber(row.box_no) || 1,
      liveCase: asNumber(row.live_case),
      livePsc: asNumber(row.live_psc),
      liveUnits: asNumber(row.live_units),
      updatedAt: row.updated_at,
    };
  }

  const barcodeMappings: Record<string, BarcodeMapping> = {};
  for (const row of barcodeRows) {
    barcodeMappings[row.barcode] = {
      barcode: row.barcode,
      itemId: row.item_id,
      sku7: row.sku7,
      basepackCode: row.basepack_code,
      productName: row.product_name,
      imageDataUrl: row.image_data_url,
      savedAt: row.saved_at,
    };
  }

  return {
    items: stockRows.map(toStockItem),
    liveEntries,
    barcodeMappings,
  };
}

export async function syncCatalogToCloud(report: ParsedStockReport): Promise<StockItem[]> {
  const uniqueItems = new Map<string, StockItem>();
  for (const item of report.items) {
    if (!item.productName.trim()) continue;
    const key = getProductBatchPkmKey(item.productName, item.batchCode, item.pkm);
    uniqueItems.set(key, item);
  }
  const entries = Array.from(uniqueItems.entries());
  const cloudItemsByKey = new Map<string, StockItem>();

  for (let start = 0; start < entries.length; start += WRITE_BATCH_SIZE) {
    const batch = entries.slice(start, start + WRITE_BATCH_SIZE);
    const {data, error} = await supabase
      .from('stock_items')
      .upsert(batch.map(([, item]) => toInsertRow(item)), {onConflict: 'identity_key'})
      .select('*');
    if (error) throw error;
    for (const row of data) {
      const item = toStockItem(row);
      cloudItemsByKey.set(getProductBatchPkmKey(item.productName, item.batchCode, item.pkm), item);
    }
  }

  return entries.flatMap(([key]) => {
    const item = cloudItemsByKey.get(key);
    return item ? [item] : [];
  });
}

export async function syncLiveEntriesToCloud(entries: Record<string, LiveStockEntry>): Promise<void> {
  const rows = Object.values(entries)
    .filter((entry) => isUuid(entry.itemId))
    .map((entry) => ({
      item_id: entry.itemId,
      box_no: Math.min(1000, Math.max(1, Math.round(entry.boxNo || 1))),
      live_case: Math.max(0, Math.round(entry.liveCase || 0)),
      live_psc: Math.max(0, Math.round(entry.livePsc || 0)),
      live_units: Math.max(0, Number(entry.liveUnits) || 0),
      updated_at: entry.updatedAt || new Date().toISOString(),
    }));

  for (let start = 0; start < rows.length; start += WRITE_BATCH_SIZE) {
    const {error} = await supabase
      .from('stock_live_entries')
      .upsert(rows.slice(start, start + WRITE_BATCH_SIZE), {onConflict: 'item_id'});
    if (error) throw error;
  }
}

export async function syncLiveEntryToCloud(entry: LiveStockEntry): Promise<void> {
  await syncLiveEntriesToCloud({[entry.itemId]: entry});
}

export async function syncBarcodeMappingsToCloud(
  mappings: Record<string, BarcodeMapping>,
): Promise<void> {
  const rows = Object.values(mappings)
    .filter((mapping) => isUuid(mapping.itemId))
    .map((mapping) => ({
      barcode: mapping.barcode,
      item_id: mapping.itemId,
      sku7: mapping.sku7 || '',
      basepack_code: mapping.basepackCode || '',
      product_name: mapping.productName,
      image_data_url: mapping.imageDataUrl || '',
      saved_at: mapping.savedAt || new Date().toISOString(),
    }));

  for (let start = 0; start < rows.length; start += WRITE_BATCH_SIZE) {
    const {error} = await supabase
      .from('stock_barcode_mappings')
      .upsert(rows.slice(start, start + WRITE_BATCH_SIZE), {onConflict: 'barcode'});
    if (error) throw error;
  }
}

export async function syncBarcodeMappingToCloud(mapping: BarcodeMapping): Promise<void> {
  await syncBarcodeMappingsToCloud({[mapping.barcode]: mapping});
}

export interface CloudSubscriptionCallbacks {
  onRefresh: () => void;
  onConnected: () => void;
  onError: (error: Error) => void;
}

export function subscribeToCloudStock(callbacks: CloudSubscriptionCallbacks): () => void {
  let refreshTimer: ReturnType<typeof setTimeout> | null = null;
  const scheduleRefresh = () => {
    if (refreshTimer) clearTimeout(refreshTimer);
    refreshTimer = setTimeout(callbacks.onRefresh, 180);
  };

  const channel = supabase
    .channel('godown-stock')
    .on('broadcast', {event: 'stock-refresh'}, scheduleRefresh)
    .on(
      'postgres_changes',
      {event: '*', schema: 'public', table: 'stock_live_entries'},
      scheduleRefresh,
    )
    .on(
      'postgres_changes',
      {event: '*', schema: 'public', table: 'stock_barcode_mappings'},
      scheduleRefresh,
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        callbacks.onConnected();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        callbacks.onError(new Error('Cloud live sync connect nahi hua.'));
      }
    });

  return () => {
    if (refreshTimer) clearTimeout(refreshTimer);
    void supabase.removeChannel(channel);
  };
}