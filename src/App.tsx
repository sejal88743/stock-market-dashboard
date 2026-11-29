import {User, onAuthStateChanged, signInWithPopup, signOut} from 'firebase/auth';
import {Boxes, Cloud, CloudOff, FileBarChart2, QrCode, Settings} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {BarcodeScannerModal} from './components/BarcodeScannerModal';
import {OfflineIndicator} from './components/OfflineIndicator';
import {PWAInstallButton} from './components/PWAInstallButton';
import {ReportsView} from './components/ReportsView';
import {SettingsView} from './components/SettingsView';
import {StockEntryView} from './components/StockEntryView';
import {auth, googleProvider} from './firebase';
import {
  checkUserHasCloudData,
  pushAllLocalDataToFirestore,
  subscribeToUserSync,
  syncBarcodeMappingToFirestore,
  syncCatalogToFirestore,
  syncLiveEntryToFirestore,
} from './services/firestoreSync';
import {BarcodeMapping, LiveStockEntry, ParsedStockReport, StockItem} from './types/stock';
import {parseStockReportCsv} from './utils/csvParser';
import {getProductPackingKey, resolveBoxNoForItem} from './utils/packingNo';
import {calculateTotalUnits} from './utils/stockMath';
import {
  MergeStockResult,
  mergeUploadedStockWithReport,
  parseUploadedStockFile,
} from './utils/stockMerge';
import {
  loadBarcodeMappings,
  loadLiveEntries,
  loadSavedReport,
  saveBarcodeMappings,
  saveLiveEntries,
  saveReport,
} from './utils/storage';

type AppTab = 'stock' | 'reports' | 'settings';

const DEFAULT_CSV_URL = '/assets/aistudio/stock_reports_23afb3ed.csv';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('stock');
  const [report, setReport] = useState<ParsedStockReport | null>(null);
  const [liveEntries, setLiveEntries] = useState<Record<string, LiveStockEntry>>({});
  const [barcodeMappings, setBarcodeMappings] = useState<Record<string, BarcodeMapping>>({});
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [barcodeMatchBanner, setBarcodeMatchBanner] = useState<{
    productName: string;
    barcode: string;
    imageDataUrl?: string;
  } | null>(null);

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [syncMessage, setSyncMessage] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState('');

  const reportRef = useRef<ParsedStockReport | null>(null);
  const liveEntriesRef = useRef<Record<string, LiveStockEntry>>({});
  const barcodeMappingsRef = useRef<Record<string, BarcodeMapping>>({});

  useEffect(() => {
    reportRef.current = report;
  }, [report]);

  useEffect(() => {
    liveEntriesRef.current = liveEntries;
  }, [liveEntries]);

  useEffect(() => {
    barcodeMappingsRef.current = barcodeMappings;
  }, [barcodeMappings]);

  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      try {
        const [savedReport, savedLive, savedBarcodes] = await Promise.all([
          loadSavedReport(),
          loadLiveEntries(),
          loadBarcodeMappings(),
        ]);

        if (cancelled) return;
        setLiveEntries(savedLive);
        setBarcodeMappings(savedBarcodes);

        if (savedReport && savedReport.items.length > 0) {
          setReport(savedReport);
          setSelectedItemId(savedReport.items[0].id);
          setLoading(false);
          return;
        }

        const res = await fetch(DEFAULT_CSV_URL);
        if (!res.ok) {
          throw new Error(`CSV fetch failed (${res.status})`);
        }
        const csvText = await res.text();
        const parsed = parseStockReportCsv(csvText, 'stock_reports.csv');
        if (cancelled) return;
        setReport(parsed);
        if (parsed.items.length > 0) {
          setSelectedItemId(parsed.items[0].id);
        }
        await saveReport(parsed);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Stock report load fail hua.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthLoading(false);
      if (!user) {
        setSyncStatus('idle');
        setSyncMessage('');
      }
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!authUser || loading) return;
    if (!authUser.emailVerified) {
      setSyncStatus('error');
      setSyncMessage('Google email verified nahi he.');
      return;
    }

    let cancelled = false;
    let unsubSync: (() => void) | null = null;

    async function startLiveSync(uid: string) {
      setSyncStatus('syncing');
      setSyncMessage('CLOUD DATA CONNECT HO RAHA HE...');
      try {
        const hasCloud = await checkUserHasCloudData(uid);
        if (cancelled) return;

        if (!hasCloud && reportRef.current) {
          await pushAllLocalDataToFirestore(
            uid,
            reportRef.current,
            liveEntriesRef.current,
            barcodeMappingsRef.current,
          );
        }
        if (cancelled) return;

        unsubSync = subscribeToUserSync(uid, {
          onCatalogUpdated: (cloudItems, meta) => {
            if (cloudItems.length === 0) return;
            const prevReport = reportRef.current;
            const totalUnits = cloudItems.reduce((sum, it) => sum + (it.units || 0), 0);
            const totalVal = cloudItems.reduce((sum, it) => sum + (it.curStkValue || 0), 0);
            const nextGrand = new Array(24).fill('');
            nextGrand[0] = 'Grand Total in Units';
            nextGrand[14] = String(totalUnits);
            nextGrand[22] = totalVal.toFixed(2);

            const nextReport: ParsedStockReport = {
              metadataRows: prevReport?.metadataRows ?? [],
              headers: prevReport?.headers ?? [],
              items: cloudItems,
              grandTotalRow: nextGrand,
              fileName: meta?.fileName || prevReport?.fileName || 'stock_reports.csv',
              loadedAt: meta?.loadedAt || new Date().toISOString(),
            };
            setReport(nextReport);
            void saveReport(nextReport);
          },
          onLiveEntriesUpdated: (cloudEntries) => {
            setLiveEntries(cloudEntries);
            void saveLiveEntries(cloudEntries);
          },
          onBarcodeMappingsUpdated: (cloudBarcodes) => {
            setBarcodeMappings(cloudBarcodes);
            void saveBarcodeMappings(cloudBarcodes);
          },
          onSyncActivity: () => {
            setSyncStatus('synced');
            setSyncMessage('LIVE SYNC ACTIVE (ALL DEVICES)');
            setLastSyncedAt(new Date().toISOString());
          },
          onError: (err) => {
            setSyncStatus('error');
            setSyncMessage(err.message);
          },
        });
      } catch (err) {
        if (!cancelled) {
          setSyncStatus('error');
          setSyncMessage(err instanceof Error ? err.message : 'Live sync connect fail hua.');
        }
      }
    }

    void startLiveSync(authUser.uid);

    return () => {
      cancelled = true;
      if (unsubSync) unsubSync();
    };
  }, [authUser, loading]);

  const handleSignIn = async () => {
    setSyncStatus('syncing');
    setSyncMessage('GOOGLE SIGN-IN OPEN HO RAHA HE...');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setSyncStatus('error');
      setSyncMessage(err instanceof Error ? err.message : 'Google login fail hua.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setSyncStatus('idle');
    setSyncMessage('LOGOUT HO GAYA (LOCAL MODE)');
  };

  const handleForceCloudPush = async () => {
    if (!authUser) return;
    setSyncStatus('syncing');
    setSyncMessage('SABHI DATA CLOUD PAR SYNC HO RAHA HE...');
    try {
      await pushAllLocalDataToFirestore(
        authUser.uid,
        reportRef.current,
        liveEntriesRef.current,
        barcodeMappingsRef.current,
      );
      setSyncStatus('synced');
      setSyncMessage('SABHI DEVICES KE LIYE CLOUD SYNC COMPLETE!');
      setLastSyncedAt(new Date().toISOString());
    } catch (err) {
      setSyncStatus('error');
      setSyncMessage(err instanceof Error ? err.message : 'Cloud sync fail hua.');
    }
  };

  const divisions = useMemo(() => {
    if (!report) return [];
    const set = new Set<string>();
    for (const item of report.items) {
      if (item.division) set.add(item.division);
    }
    return Array.from(set);
  }, [report]);

  const selectedItem = useMemo(() => {
    if (!report) return null;
    return report.items.find((it) => it.id === selectedItemId) ?? report.items[0] ?? null;
  }, [report, selectedItemId]);

  const handleSaveLiveStock = (
    item: StockItem,
    liveCase: number,
    livePsc: number,
    requestedBoxNo: number,
  ) => {
    const liveUnits = calculateTotalUnits(liveCase, livePsc, item.upc);
    const compositeKey = getProductPackingKey(item);
    const currentEntries = liveEntriesRef.current;
    const existing = currentEntries[item.id];
    const fallbackResolved = resolveBoxNoForItem(item, currentEntries);
    const clampedBox = Number.isFinite(requestedBoxNo)
      ? Math.min(1000, Math.max(1, requestedBoxNo))
      : existing?.boxNo || fallbackResolved.boxNo;

    const entry: LiveStockEntry = {
      itemId: item.id,
      compositeKey,
      boxNo: clampedBox,
      liveCase,
      livePsc,
      liveUnits,
      updatedAt: new Date().toISOString(),
    };

    const next = {...currentEntries, [item.id]: entry};
    setLiveEntries(next);
    void saveLiveEntries(next);

    if (authUser) {
      void syncLiveEntryToFirestore(authUser.uid, entry)
        .then(() => {
          setLastSyncedAt(new Date().toISOString());
          setSyncStatus('synced');
        })
        .catch((err) => {
          setSyncStatus('error');
          setSyncMessage(err instanceof Error ? err.message : 'Entry sync fail');
        });
    }
  };

  const handleSelectMatchedProduct = (item: StockItem, mapping: BarcodeMapping) => {
    setSelectedItemId(item.id);
    setActiveTab('stock');
    setScannerOpen(false);
    setBarcodeMatchBanner({
      productName: item.productName,
      barcode: mapping.barcode,
      imageDataUrl: mapping.imageDataUrl,
    });
  };

  const handleSaveBarcodeMapping = (mapping: BarcodeMapping) => {
    const next = {...barcodeMappingsRef.current, [mapping.barcode]: mapping};
    setBarcodeMappings(next);
    void saveBarcodeMappings(next);

    if (authUser) {
      void syncBarcodeMappingToFirestore(authUser.uid, mapping)
        .then(() => {
          setLastSyncedAt(new Date().toISOString());
          setSyncStatus('synced');
        })
        .catch((err) => {
          setSyncStatus('error');
          setSyncMessage(err instanceof Error ? err.message : 'Barcode sync fail');
        });
    }

    setSelectedItemId(mapping.itemId);
    setActiveTab('stock');
    setScannerOpen(false);
    setBarcodeMatchBanner({
      productName: mapping.productName,
      barcode: mapping.barcode,
      imageDataUrl: mapping.imageDataUrl,
    });
  };

  const handleUploadNewCsv = async (file: File) => {
    const parsed = await parseUploadedStockFile(file);
    setReport(parsed);
    if (parsed.items.length > 0) {
      setSelectedItemId(parsed.items[0].id);
    }
    await saveReport(parsed);
    if (authUser) {
      setSyncStatus('syncing');
      await syncCatalogToFirestore(authUser.uid, parsed);
      setSyncStatus('synced');
      setLastSyncedAt(new Date().toISOString());
    }
  };

  const handleMergeStockFile = async (file: File): Promise<MergeStockResult> => {
    if (!reportRef.current) {
      throw new Error('Base stock report abhi load nahi hua.');
    }
    const uploaded = await parseUploadedStockFile(file);
    const result = mergeUploadedStockWithReport(reportRef.current, uploaded);
    setReport(result.mergedReport);
    await saveReport(result.mergedReport);

    if (authUser) {
      setSyncStatus('syncing');
      setSyncMessage('UPDATED UNITS CLOUD PAR SYNC HO RAHE HE...');
      await syncCatalogToFirestore(authUser.uid, result.mergedReport);
      setSyncStatus('synced');
      setSyncMessage(
        `SYNCED: ${result.updatedCount} UPDATED, ${result.addedCount} ADDED`,
      );
      setLastSyncedAt(new Date().toISOString());
    }

    return result;
  };

  return (
    <div className="min-h-screen bg-white text-black flex flex-col max-w-6xl mx-auto border-x border-black">
      {/* ULTRA-COMPACT STICKY TOP BAR */}
      <header className="sticky top-0 z-30 bg-white text-black border-b border-black p-[3px] flex flex-col gap-[3px]">
        <div className="flex items-center justify-between gap-[7px] min-h-[20px]">
          <div className="flex items-center gap-1 min-w-0">
            <img src="/icon.svg" alt="Godown Stock" className="w-4 h-4 shrink-0" />
            <span className="text-[11px] font-bold uppercase truncate text-black">
              GODOWN STOCK LIVE — CONFIANCE OVERSEAS EXIM LLP
            </span>
          </div>
          <div className="flex items-stretch gap-[7px] shrink-0">
            <button
              type="button"
              onClick={() => {
                if (authUser) {
                  setActiveTab('settings');
                } else {
                  void handleSignIn();
                }
              }}
              className={`min-h-[20px] p-0 px-1 flex items-center gap-1 border border-black text-[11px] font-bold uppercase shrink-0 ${
                authUser
                  ? syncStatus === 'error'
                    ? 'bg-rose-300'
                    : syncStatus === 'syncing'
                    ? 'bg-amber-300'
                    : 'bg-emerald-300'
                  : 'bg-sky-200'
              }`}
              title={authUser ? `Synced: ${authUser.email}` : 'Login for cross-device live sync'}
            >
              {authUser ? <Cloud className="w-3 h-3 shrink-0" /> : <CloudOff className="w-3 h-3 shrink-0" />}
              <span>{authUser ? 'SYNC ON' : 'SYNC LOGIN'}</span>
            </button>
            <PWAInstallButton />
          </div>
        </div>

        {/* TOP PAGE NAVIGATION BUTTONS (4 TABS: STOCK ENTRY, SCAN, REPORTS, SETTINGS) */}
        <nav className="grid grid-cols-4 gap-[7px]">
          <button
            type="button"
            onClick={() => setActiveTab('stock')}
            className={`min-h-[22px] p-0 flex items-center justify-center gap-1 text-[11px] font-bold uppercase text-black border border-black ${
              activeTab === 'stock' ? 'bg-amber-300' : 'bg-white'
            }`}
          >
            <Boxes className="w-3 h-3 shrink-0" />
            <span>STOCK ENTRY</span>
          </button>

          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="min-h-[22px] p-0 bg-rose-300 text-black flex items-center justify-center gap-1 text-[11px] font-bold uppercase border border-black active:bg-rose-200"
          >
            <QrCode className="w-3 h-3 shrink-0" />
            <span>SCAN</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('reports')}
            className={`min-h-[22px] p-0 flex items-center justify-center gap-1 text-[11px] font-bold uppercase text-black border border-black ${
              activeTab === 'reports' ? 'bg-emerald-300' : 'bg-white'
            }`}
          >
            <FileBarChart2 className="w-3 h-3 shrink-0" />
            <span>REPORTS</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`min-h-[22px] p-0 flex items-center justify-center gap-1 text-[11px] font-bold uppercase text-black border border-black ${
              activeTab === 'settings' ? 'bg-sky-300' : 'bg-white'
            }`}
          >
            <Settings className="w-3 h-3 shrink-0" />
            <span>SETTINGS</span>
          </button>
        </nav>

        <OfflineIndicator />
      </header>

      {/* MAIN SCROLLABLE CONTENT */}
      <main className="flex-1 bg-white text-black p-[7px]">
        {loading ? (
          <div className="p-2 text-center bg-amber-200 text-black text-[11px] font-bold uppercase border border-black">
            STOCK REPORT LOAD HO RAHA HE...
          </div>
        ) : loadError ? (
          <div className="p-2 text-center bg-rose-300 text-black text-[11px] font-bold uppercase border border-black">
            {loadError}
          </div>
        ) : report ? (
          activeTab === 'stock' ? (
            <StockEntryView
              items={report.items}
              divisions={divisions}
              liveEntries={liveEntries}
              barcodeMappings={barcodeMappings}
              selectedItemId={selectedItemId}
              onSelectItemId={setSelectedItemId}
              onSaveLiveStock={handleSaveLiveStock}
              onOpenScanner={() => setScannerOpen(true)}
              barcodeMatchBanner={barcodeMatchBanner}
              onDismissBarcodeBanner={() => setBarcodeMatchBanner(null)}
            />
          ) : activeTab === 'reports' ? (
            <ReportsView
              report={report}
              divisions={divisions}
              liveEntries={liveEntries}
              onUploadNewCsv={handleUploadNewCsv}
            />
          ) : (
            <SettingsView
              report={report}
              liveEntries={liveEntries}
              barcodeMappings={barcodeMappings}
              authUser={authUser}
              authLoading={authLoading}
              syncStatus={syncStatus}
              syncMessage={syncMessage}
              lastSyncedAt={lastSyncedAt}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              onForceCloudPush={handleForceCloudPush}
              onMergeStockFile={handleMergeStockFile}
            />
          )
        ) : null}
      </main>

      {/* BARCODE SCANNER MODAL */}
      {report && (
        <BarcodeScannerModal
          isOpen={scannerOpen}
          items={report.items}
          selectedItem={selectedItem}
          barcodeMappings={barcodeMappings}
          onClose={() => setScannerOpen(false)}
          onSelectMatchedProduct={handleSelectMatchedProduct}
          onSaveBarcodeMapping={handleSaveBarcodeMapping}
        />
      )}
    </div>
  );
}
