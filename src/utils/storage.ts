import {BarcodeMapping, LiveStockEntry, ParsedStockReport} from '../types/stock';

const DB_NAME = 'godown_stock_live_db';
const DB_VERSION = 1;
const STORE_KV = 'kv_store';

const KEY_REPORT = 'stock_report_v1';
const KEY_LIVE_MAP = 'live_stock_entries_v1';
const KEY_BARCODE_MAP = 'barcode_mappings_v1';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readonly');
      const store = tx.objectStore(STORE_KV);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readwrite');
      const store = tx.objectStore(STORE_KV);
      const req = store.put(value, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Fallback to localStorage if IndexedDB fails
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore quota exceeded on fallback
    }
  }
}

export async function loadSavedReport(): Promise<ParsedStockReport | null> {
  return idbGet<ParsedStockReport>(KEY_REPORT);
}

export async function saveReport(report: ParsedStockReport): Promise<void> {
  await idbSet(KEY_REPORT, report);
}

export async function loadLiveEntries(): Promise<Record<string, LiveStockEntry>> {
  const res = await idbGet<Record<string, LiveStockEntry>>(KEY_LIVE_MAP);
  return res ?? {};
}

export async function saveLiveEntries(entries: Record<string, LiveStockEntry>): Promise<void> {
  await idbSet(KEY_LIVE_MAP, entries);
}

export async function loadBarcodeMappings(): Promise<Record<string, BarcodeMapping>> {
  const res = await idbGet<Record<string, BarcodeMapping>>(KEY_BARCODE_MAP);
  return res ?? {};
}

export async function saveBarcodeMappings(mappings: Record<string, BarcodeMapping>): Promise<void> {
  await idbSet(KEY_BARCODE_MAP, mappings);
}
