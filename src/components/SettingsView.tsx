import {User} from 'firebase/auth';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  FileSpreadsheet,
  LogIn,
  LogOut,
  RefreshCw,
  Upload,
} from 'lucide-react';
import {ChangeEvent, useRef, useState} from 'react';
import {BarcodeMapping, LiveStockEntry, ParsedStockReport} from '../types/stock';
import {formatInt} from '../utils/stockMath';
import {MergeStockResult} from '../utils/stockMerge';

interface SettingsViewProps {
  report: ParsedStockReport;
  liveEntries: Record<string, LiveStockEntry>;
  barcodeMappings: Record<string, BarcodeMapping>;
  authUser: User | null;
  authLoading: boolean;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  syncMessage: string;
  lastSyncedAt: string;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onForceCloudPush: () => Promise<void>;
  onMergeStockFile: (file: File) => Promise<MergeStockResult>;
}

export function SettingsView({
  report,
  liveEntries,
  barcodeMappings,
  authUser,
  authLoading,
  syncStatus,
  syncMessage,
  lastSyncedAt,
  onSignIn,
  onSignOut,
  onForceCloudPush,
  onMergeStockFile,
}: SettingsViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [mergeResult, setMergeResult] = useState<MergeStockResult | null>(null);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError('');
    try {
      const result = await onMergeStockFile(file);
      setMergeResult(result);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'XLS/CSV file merge fail hua.',
      );
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="flex flex-col gap-[7px] bg-white text-black">
      {/* 1. LIVE CROSS-DEVICE SYNC PANEL */}
      <div className="flex flex-col border border-black bg-white text-black">
        <div className="flex items-center justify-between bg-sky-300 text-black px-1 min-h-[24px] border-b border-black">
          <span className="flex items-center gap-1 text-[12px] font-bold uppercase">
            {authUser ? <Cloud className="w-3.5 h-3.5" /> : <CloudOff className="w-3.5 h-3.5" />}
            LIVE DEVICE SYNC (CLOUD)
          </span>
          <span
            className={`px-1 border border-black text-[11px] font-bold uppercase ${
              authUser
                ? syncStatus === 'error'
                  ? 'bg-rose-300'
                  : syncStatus === 'syncing'
                  ? 'bg-amber-300'
                  : 'bg-emerald-300'
                : 'bg-white'
            }`}
          >
            {authUser
              ? syncStatus === 'syncing'
                ? 'SYNCING...'
                : syncStatus === 'error'
                ? 'SYNC ERROR'
                : 'LIVE ON'
              : 'OFFLINE ONLY'}
          </span>
        </div>

        <div className="p-[7px] flex flex-col gap-[7px] bg-white">
          <div className="bg-amber-100 border border-black px-1 py-0.5 text-[11px] font-bold">
            SABHI PHONES/PC ME EK HI GOOGLE ID SE LOGIN KARNE PAR STOCK, UNITS, BOX NO AUR BARCODE TURANT LIVE SYNC HOGA.
          </div>

          {authLoading ? (
            <div className="bg-amber-200 border border-black min-h-[28px] flex items-center justify-center text-[11px] font-bold uppercase">
              ACCOUNT CHECK HO RAHA HE...
            </div>
          ) : authUser ? (
            <div className="flex flex-col gap-[7px]">
              <div className="grid grid-cols-12 gap-[7px]">
                <div className="col-span-8 bg-emerald-100 border border-black px-1 min-h-[28px] flex flex-col justify-center">
                  <div className="text-[11px] font-bold truncate">
                    {authUser.email || authUser.displayName || 'SIGNED IN'}
                  </div>
                  {lastSyncedAt && (
                    <div className="text-[11px] font-bold">
                      SYNC: {new Date(lastSyncedAt).toLocaleTimeString()}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="col-span-4 min-h-[28px] p-0 bg-rose-300 text-black border border-black flex items-center justify-center gap-1 text-[11px] font-bold uppercase"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span>LOGOUT</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => void onForceCloudPush()}
                disabled={syncStatus === 'syncing'}
                className="min-h-[30px] p-0 bg-sky-300 text-black border border-black flex items-center justify-center gap-1 text-[12px] font-bold uppercase disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                <span>SYNC ALL DEVICES NOW</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="min-h-[32px] p-0 bg-emerald-300 text-black border border-black flex items-center justify-center gap-1 text-[12px] font-bold uppercase"
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span>GOOGLE LOGIN &amp; LIVE SYNC ON</span>
            </button>
          )}

          {syncMessage && (
            <div
              className={`border border-black px-1 min-h-[24px] flex items-center text-[11px] font-bold ${
                syncStatus === 'error' ? 'bg-rose-200' : 'bg-lime-200'
              }`}
            >
              {syncMessage}
            </div>
          )}
        </div>
      </div>

      {/* 2. STOCK XLS / CSV UPLOAD & SMART MERGE SECTION */}
      <div className="flex flex-col border border-black bg-white text-black">
        <div className="flex items-center justify-between bg-amber-300 text-black px-1 min-h-[24px] border-b border-black">
          <span className="flex items-center gap-1 text-[12px] font-bold uppercase">
            <FileSpreadsheet className="w-3.5 h-3.5" />
            STOCK XLS / CSV UPLOAD (UNIT UPDATE &amp; ADD)
          </span>
        </div>

        <div className="p-[7px] flex flex-col gap-[7px] bg-white">
          <div className="bg-violet-100 border border-black px-1 py-0.5 text-[11px] font-bold">
            PRODUCT NAME + BATCH CODE + PKM MATCH HONE PAR NEW UNITS UPDATE HONGE. AGAR PRODUCT LIST ME NAHI HE TO NAYA ADD HOGA.
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="min-h-[34px] p-0 bg-lime-300 text-black border border-black flex items-center justify-center gap-1 text-[13px] font-bold uppercase disabled:opacity-60 active:bg-lime-200"
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span>
              {uploading ? 'FILE MERGE & SYNC HO RAHA HE...' : 'UPLOAD STOCK XLS / XLSX / CSV'}
            </span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xls,.xlsx,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={handleFileChange}
            className="hidden"
          />

          {uploadError && (
            <div className="bg-rose-300 border border-black px-1 min-h-[26px] flex items-center text-[11px] font-bold">
              {uploadError}
            </div>
          )}

          {mergeResult && (
            <div className="flex flex-col gap-[7px]">
              <div className="bg-emerald-300 border border-black px-1 min-h-[24px] flex items-center gap-1 text-[11px] font-bold uppercase">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  MERGE COMPLETE ({mergeResult.totalIncoming} ROWS SCANNED)
                </span>
              </div>

              <div className="grid grid-cols-3 gap-[7px] text-center">
                <div className="bg-amber-200 border border-black p-0 min-h-[34px] flex flex-col justify-center">
                  <div className="text-[11px] leading-tight">UPDATED</div>
                  <div className="text-[14px] leading-tight">
                    {formatInt(mergeResult.updatedCount)}
                  </div>
                </div>
                <div className="bg-emerald-200 border border-black p-0 min-h-[34px] flex flex-col justify-center">
                  <div className="text-[11px] leading-tight">NEW ADDED</div>
                  <div className="text-[14px] leading-tight">
                    {formatInt(mergeResult.addedCount)}
                  </div>
                </div>
                <div className="bg-sky-200 border border-black p-0 min-h-[34px] flex flex-col justify-center">
                  <div className="text-[11px] leading-tight">TOTAL LIST</div>
                  <div className="text-[14px] leading-tight">
                    {formatInt(mergeResult.mergedReport.items.length)}
                  </div>
                </div>
              </div>

              {mergeResult.samples.length > 0 && (
                <div className="overflow-x-auto max-h-56 border border-black bg-white">
                  <table className="w-full border-collapse text-[11px] font-bold whitespace-nowrap">
                    <thead>
                      <tr className="bg-sky-200 text-black">
                        <th className="border border-black px-1 py-0.5 text-left">STATUS</th>
                        <th className="border border-black px-1 py-0.5 text-left">PRODUCT NAME</th>
                        <th className="border border-black px-1 py-0.5 text-left">BATCH</th>
                        <th className="border border-black px-1 py-0.5 text-left">PKM</th>
                        <th className="border border-black px-1 py-0.5 text-right">UNITS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {mergeResult.samples.map((row, idx) => (
                        <tr
                          key={`${row.productName}-${row.batchCode}-${idx}`}
                          className={row.status === 'ADDED' ? 'bg-emerald-100' : 'bg-amber-50'}
                        >
                          <td className="border border-black px-1 py-0.5">
                            {row.status}
                          </td>
                          <td className="border border-black px-1 py-0.5 max-w-[140px] truncate">
                            {row.productName}
                          </td>
                          <td className="border border-black px-1 py-0.5">
                            {row.batchCode || '-'}
                          </td>
                          <td className="border border-black px-1 py-0.5">
                            {row.pkm || '-'}
                          </td>
                          <td className="border border-black px-1 py-0.5 text-right">
                            {row.status === 'UPDATED'
                              ? `${row.oldUnits} -> ${row.newUnits}`
                              : row.newUnits}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 3. CURRENT APP DATA SUMMARY */}
      <div className="grid grid-cols-3 gap-[7px] text-center">
        <div className="bg-sky-200 border border-black p-0 min-h-[34px] flex flex-col justify-center">
          <div className="text-[11px] leading-tight">PRODUCTS</div>
          <div className="text-[13px] leading-tight">{formatInt(report.items.length)}</div>
        </div>
        <div className="bg-emerald-200 border border-black p-0 min-h-[34px] flex flex-col justify-center">
          <div className="text-[11px] leading-tight">SAVED LIVE</div>
          <div className="text-[13px] leading-tight">
            {formatInt(Object.keys(liveEntries).length)}
          </div>
        </div>
        <div className="bg-rose-200 border border-black p-0 min-h-[34px] flex flex-col justify-center">
          <div className="text-[11px] leading-tight">BARCODES</div>
          <div className="text-[13px] leading-tight">
            {formatInt(Object.keys(barcodeMappings).length)}
          </div>
        </div>
      </div>
    </div>
  );
}
