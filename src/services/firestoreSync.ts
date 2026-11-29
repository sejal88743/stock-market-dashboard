import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {OperationType, db, handleFirestoreError} from '../firebase';
import {
  BarcodeMapping,
  LiveStockEntry,
  ParsedStockReport,
  StockItem,
} from '../types/stock';
import {buildRawCellsFromItem} from '../utils/stockMerge';

const CHUNK_SIZE = 150;

function fnv1aHash(str: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x811c9dc5);
  }
  return `${(h1 >>> 0).toString(36)}_${(h2 >>> 0).toString(36)}`;
}

export function safeEntryDocId(itemId: string): string {
  return `e_${fnv1aHash(itemId)}`;
}

export function safeBarcodeDocId(barcode: string): string {
  return `b_${fnv1aHash(barcode)}`;
}

function toCompactCloudItem(item: StockItem): Record<string, string | number> {
  return {
    id: String(item.id ?? ''),
    srNo: String(item.srNo ?? ''),
    division: String(item.division ?? ''),
    basepackCode: String(item.basepackCode ?? ''),
    sku7: String(item.sku7 ?? ''),
    productName: String(item.productName ?? ''),
    hsnNumber: String(item.hsnNumber ?? ''),
    hsnDescription: String(item.hsnDescription ?? ''),
    location: String(item.location ?? ''),
    pkm: String(item.pkm ?? ''),
    batchCode: String(item.batchCode ?? ''),
    expiryMonth: String(item.expiryMonth ?? ''),
    expiryDate: String(item.expiryDate ?? ''),
    daysToExpire: String(item.daysToExpire ?? ''),
    upc: Number(item.upc) || 0,
    units: Number(item.units) || 0,
    stocksInDays: String(item.stocksInDays ?? ''),
    purRate: Number(item.purRate) || 0,
    purRateTax: Number(item.purRateTax) || 0,
    cgst: Number(item.cgst) || 0,
    sgst: Number(item.sgst) || 0,
    tur: Number(item.tur) || 0,
    mrp: Number(item.mrp) || 0,
    curStkValue: Number(item.curStkValue) || 0,
    tonnage: Number(item.tonnage) || 0,
  };
}

function hydrateStockItem(raw: Record<string, unknown>): StockItem {
  const item: StockItem = {
    id: String(raw.id ?? ''),
    srNo: String(raw.srNo ?? ''),
    division: String(raw.division ?? ''),
    basepackCode: String(raw.basepackCode ?? ''),
    sku7: String(raw.sku7 ?? ''),
    productName: String(raw.productName ?? ''),
    hsnNumber: String(raw.hsnNumber ?? ''),
    hsnDescription: String(raw.hsnDescription ?? ''),
    location: String(raw.location ?? ''),
    pkm: String(raw.pkm ?? ''),
    batchCode: String(raw.batchCode ?? ''),
    expiryMonth: String(raw.expiryMonth ?? ''),
    expiryDate: String(raw.expiryDate ?? ''),
    daysToExpire: String(raw.daysToExpire ?? ''),
    upc: Number(raw.upc) || 0,
    units: Number(raw.units) || 0,
    stocksInDays: String(raw.stocksInDays ?? ''),
    purRate: Number(raw.purRate) || 0,
    purRateTax: Number(raw.purRateTax) || 0,
    cgst: Number(raw.cgst) || 0,
    sgst: Number(raw.sgst) || 0,
    tur: Number(raw.tur) || 0,
    mrp: Number(raw.mrp) || 0,
    curStkValue: Number(raw.curStkValue) || 0,
    tonnage: Number(raw.tonnage) || 0,
    rawCells: [],
  };
  item.rawCells = buildRawCellsFromItem(item);
  return item;
}

export async function syncCatalogToFirestore(
  uid: string,
  report: ParsedStockReport,
): Promise<void> {
  const metaPath = `users/${uid}/reportMeta/current`;
  const chunksColPath = `users/${uid}/stockChunks`;
  const syncVersion = `${Date.now()}`;
  const totalItems = report.items.length;
  const totalChunks = Math.max(1, Math.ceil(totalItems / CHUNK_SIZE));

  try {
    // Check existing chunk count to clean up stale trailing chunks if catalog shrank
    const existingSnap = await getDocs(
      query(collection(db, chunksColPath), where('ownerId', '==', uid)),
    );

    const batch = writeBatch(db);

    for (let idx = 0; idx < totalChunks; idx++) {
      const slice = report.items
        .slice(idx * CHUNK_SIZE, (idx + 1) * CHUNK_SIZE)
        .map(toCompactCloudItem);
      const chunkDocRef = doc(db, chunksColPath, `chunk_${idx}`);
      batch.set(chunkDocRef, {
        ownerId: uid,
        chunkIndex: idx,
        totalChunks,
        syncVersion,
        items: slice,
        updatedAt: serverTimestamp(),
      });
    }

    for (const oldDoc of existingSnap.docs) {
      const match = /^chunk_(\d+)$/.exec(oldDoc.id);
      const idxNum = match ? Number(match[1]) : -1;
      if (idxNum < 0 || idxNum >= totalChunks) {
        batch.delete(oldDoc.ref);
      }
    }

    batch.set(doc(db, metaPath), {
      ownerId: uid,
      fileName: (report.fileName || 'stock_reports.csv').slice(0, 200),
      loadedAt: (report.loadedAt || new Date().toISOString()).slice(0, 64),
      totalItems,
      syncVersion,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, chunksColPath);
  }
}

export async function syncLiveEntryToFirestore(
  uid: string,
  entry: LiveStockEntry,
): Promise<void> {
  const docId = safeEntryDocId(entry.itemId);
  const path = `users/${uid}/liveEntries/${docId}`;
  try {
    await setDoc(doc(db, path), {
      ownerId: uid,
      itemId: String(entry.itemId).slice(0, 300),
      compositeKey: String(entry.compositeKey || entry.itemId).slice(0, 500),
      boxNo: Math.min(1000, Math.max(1, Math.round(entry.boxNo || 1))),
      liveCase: Math.min(1000000, Math.max(0, Math.round(entry.liveCase || 0))),
      livePsc: Math.min(1000000, Math.max(0, Math.round(entry.livePsc || 0))),
      liveUnits: Math.min(10000000, Math.max(0, Math.round(entry.liveUnits || 0))),
      clientUpdatedAt: (entry.updatedAt || new Date().toISOString()).slice(0, 64),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncBarcodeMappingToFirestore(
  uid: string,
  mapping: BarcodeMapping,
): Promise<void> {
  const docId = safeBarcodeDocId(mapping.barcode);
  const path = `users/${uid}/barcodeMappings/${docId}`;
  try {
    await setDoc(doc(db, path), {
      ownerId: uid,
      barcode: String(mapping.barcode).slice(0, 200),
      itemId: String(mapping.itemId).slice(0, 300),
      sku7: String(mapping.sku7 || '').slice(0, 100),
      basepackCode: String(mapping.basepackCode || '').slice(0, 100),
      productName: String(mapping.productName).slice(0, 300),
      imageDataUrl: String(mapping.imageDataUrl || '').slice(0, 195000),
      savedAt: (mapping.savedAt || new Date().toISOString()).slice(0, 64),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function pushAllLocalDataToFirestore(
  uid: string,
  report: ParsedStockReport | null,
  liveEntries: Record<string, LiveStockEntry>,
  barcodeMappings: Record<string, BarcodeMapping>,
): Promise<void> {
  if (report && report.items.length > 0) {
    await syncCatalogToFirestore(uid, report);
  }

  const entries = Object.values(liveEntries);
  const entriesPath = `users/${uid}/liveEntries`;
  for (let i = 0; i < entries.length; i += 400) {
    try {
      const batch = writeBatch(db);
      const slice = entries.slice(i, i + 400);
      for (const entry of slice) {
        const docId = safeEntryDocId(entry.itemId);
        batch.set(doc(db, entriesPath, docId), {
          ownerId: uid,
          itemId: String(entry.itemId).slice(0, 300),
          compositeKey: String(entry.compositeKey || entry.itemId).slice(0, 500),
          boxNo: Math.min(1000, Math.max(1, Math.round(entry.boxNo || 1))),
          liveCase: Math.min(1000000, Math.max(0, Math.round(entry.liveCase || 0))),
          livePsc: Math.min(1000000, Math.max(0, Math.round(entry.livePsc || 0))),
          liveUnits: Math.min(10000000, Math.max(0, Math.round(entry.liveUnits || 0))),
          clientUpdatedAt: (entry.updatedAt || new Date().toISOString()).slice(0, 64),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, entriesPath);
    }
  }

  const mappings = Object.values(barcodeMappings);
  const mappingsPath = `users/${uid}/barcodeMappings`;
  for (let i = 0; i < mappings.length; i += 200) {
    try {
      const batch = writeBatch(db);
      const slice = mappings.slice(i, i + 200);
      for (const mapping of slice) {
        const docId = safeBarcodeDocId(mapping.barcode);
        batch.set(doc(db, mappingsPath, docId), {
          ownerId: uid,
          barcode: String(mapping.barcode).slice(0, 200),
          itemId: String(mapping.itemId).slice(0, 300),
          sku7: String(mapping.sku7 || '').slice(0, 100),
          basepackCode: String(mapping.basepackCode || '').slice(0, 100),
          productName: String(mapping.productName).slice(0, 300),
          imageDataUrl: String(mapping.imageDataUrl || '').slice(0, 195000),
          savedAt: (mapping.savedAt || new Date().toISOString()).slice(0, 64),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, mappingsPath);
    }
  }
}

export async function checkUserHasCloudData(uid: string): Promise<boolean> {
  const metaPath = `users/${uid}/reportMeta`;
  try {
    const snap = await getDocs(
      query(collection(db, metaPath), where('ownerId', '==', uid)),
    );
    return !snap.empty;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, metaPath);
  }
}

export async function clearCloudLiveEntry(uid: string, itemId: string): Promise<void> {
  const docId = safeEntryDocId(itemId);
  const path = `users/${uid}/liveEntries/${docId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface SyncSubscriptionCallbacks {
  onCatalogUpdated: (items: StockItem[], meta: {fileName: string; loadedAt: string} | null) => void;
  onLiveEntriesUpdated: (entries: Record<string, LiveStockEntry>) => void;
  onBarcodeMappingsUpdated: (mappings: Record<string, BarcodeMapping>) => void;
  onSyncActivity: () => void;
  onError?: (err: Error) => void;
}

export function subscribeToUserSync(
  uid: string,
  callbacks: SyncSubscriptionCallbacks,
): () => void {
  let latestMeta: {fileName: string; loadedAt: string; syncVersion: string} | null = null;
  let latestChunks: Array<{
    chunkIndex: number;
    totalChunks: number;
    syncVersion: string;
    items: StockItem[];
  }> = [];

  const emitCatalogIfReady = () => {
    if (latestChunks.length === 0) return;
    const targetVersion = latestMeta?.syncVersion || latestChunks[0].syncVersion;
    const matchingChunks = latestChunks
      .filter((c) => c.syncVersion === targetVersion)
      .sort((a, b) => a.chunkIndex - b.chunkIndex);

    const expectedTotal = matchingChunks[0]?.totalChunks ?? 0;
    if (expectedTotal > 0 && matchingChunks.length >= expectedTotal) {
      const combinedItems = matchingChunks.flatMap((c) => c.items);
      callbacks.onCatalogUpdated(
        combinedItems,
        latestMeta
          ? {fileName: latestMeta.fileName, loadedAt: latestMeta.loadedAt}
          : null,
      );
      callbacks.onSyncActivity();
    }
  };

  const metaPath = `users/${uid}/reportMeta`;
  const unsubMeta = onSnapshot(
    query(collection(db, metaPath), where('ownerId', '==', uid)),
    (snapshot) => {
      const currentDoc = snapshot.docs.find((d) => d.id === 'current') ?? snapshot.docs[0];
      if (currentDoc) {
        const data = currentDoc.data();
        latestMeta = {
          fileName: String(data.fileName ?? 'stock_reports.csv'),
          loadedAt: String(data.loadedAt ?? new Date().toISOString()),
          syncVersion: String(data.syncVersion ?? ''),
        };
        emitCatalogIfReady();
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, metaPath);
      } catch (e) {
        callbacks.onError?.(e instanceof Error ? e : new Error(String(e)));
      }
    },
  );

  const chunksPath = `users/${uid}/stockChunks`;
  const unsubChunks = onSnapshot(
    query(collection(db, chunksPath), where('ownerId', '==', uid)),
    (snapshot) => {
      latestChunks = snapshot.docs.map((d) => {
        const data = d.data();
        const rawList = Array.isArray(data.items) ? data.items : [];
        return {
          chunkIndex: Number(data.chunkIndex) || 0,
          totalChunks: Number(data.totalChunks) || 1,
          syncVersion: String(data.syncVersion ?? ''),
          items: rawList.map((raw) => hydrateStockItem(raw as Record<string, unknown>)),
        };
      });
      emitCatalogIfReady();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, chunksPath);
      } catch (e) {
        callbacks.onError?.(e instanceof Error ? e : new Error(String(e)));
      }
    },
  );

  const entriesPath = `users/${uid}/liveEntries`;
  const unsubEntries = onSnapshot(
    query(collection(db, entriesPath), where('ownerId', '==', uid)),
    (snapshot) => {
      const map: Record<string, LiveStockEntry> = {};
      for (const d of snapshot.docs) {
        const data = d.data();
        const itemId = String(data.itemId ?? '');
        if (!itemId) continue;
        map[itemId] = {
          itemId,
          compositeKey: String(data.compositeKey ?? ''),
          boxNo: Number(data.boxNo) || 1,
          liveCase: Number(data.liveCase) || 0,
          livePsc: Number(data.livePsc) || 0,
          liveUnits: Number(data.liveUnits) || 0,
          updatedAt: String(data.clientUpdatedAt ?? new Date().toISOString()),
        };
      }
      callbacks.onLiveEntriesUpdated(map);
      callbacks.onSyncActivity();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, entriesPath);
      } catch (e) {
        callbacks.onError?.(e instanceof Error ? e : new Error(String(e)));
      }
    },
  );

  const barcodesPath = `users/${uid}/barcodeMappings`;
  const unsubBarcodes = onSnapshot(
    query(collection(db, barcodesPath), where('ownerId', '==', uid)),
    (snapshot) => {
      const map: Record<string, BarcodeMapping> = {};
      for (const d of snapshot.docs) {
        const data = d.data();
        const barcode = String(data.barcode ?? '');
        if (!barcode) continue;
        map[barcode] = {
          barcode,
          itemId: String(data.itemId ?? ''),
          sku7: String(data.sku7 ?? ''),
          basepackCode: String(data.basepackCode ?? ''),
          productName: String(data.productName ?? ''),
          imageDataUrl: String(data.imageDataUrl ?? ''),
          savedAt: String(data.savedAt ?? new Date().toISOString()),
        };
      }
      callbacks.onBarcodeMappingsUpdated(map);
      callbacks.onSyncActivity();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, barcodesPath);
      } catch (e) {
        callbacks.onError?.(e instanceof Error ? e : new Error(String(e)));
      }
    },
  );

  return () => {
    unsubMeta();
    unsubChunks();
    unsubEntries();
    unsubBarcodes();
  };
}
