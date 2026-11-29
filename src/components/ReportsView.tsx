import {FileSpreadsheet, FileText, Search, Upload} from 'lucide-react';
import {ChangeEvent, useMemo, useRef, useState} from 'react';
import {LiveStockEntry, ParsedStockReport} from '../types/stock';
import {buildReconciledRows, downloadPdfReport, downloadXlsReport} from '../utils/exportReports';
import {formatCurrency, formatInt} from '../utils/stockMath';

interface ReportsViewProps {
  report: ParsedStockReport;
  divisions: string[];
  liveEntries: Record<string, LiveStockEntry>;
  onUploadNewCsv: (file: File) => Promise<void>;
}

type FilterMode = 'ALL' | 'COUNTED' | 'DIFF';

export function ReportsView({
  report,
  divisions,
  liveEntries,
  onUploadNewCsv,
}: ReportsViewProps) {
  const [filterMode, setFilterMode] = useState<FilterMode>('ALL');
  const [selectedDivision, setSelectedDivision] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [exportStatus, setExportStatus] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const allReconciled = useMemo(
    () => buildReconciledRows(report.items, liveEntries),
    [report.items, liveEntries],
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allReconciled.filter((r) => {
      if (selectedDivision !== 'ALL' && r.item.division !== selectedDivision) {
        return false;
      }
      if (filterMode === 'COUNTED' && !r.isCounted) return false;
      if (filterMode === 'DIFF' && (!r.isCounted || r.stockDiff === 0)) return false;
      if (!q) return true;
      return (
        r.item.productName.toLowerCase().includes(q) ||
        String(r.item.mrp).includes(q) ||
        r.item.sku7.toLowerCase().includes(q) ||
        r.item.batchCode.toLowerCase().includes(q) ||
        r.item.location.toLowerCase().includes(q) ||
        (r.boxNo ? String(r.boxNo) === q : false)
      );
    });
  }, [allReconciled, filterMode, selectedDivision, searchQuery]);

  const totals = useMemo(() => {
    let reportUnits = 0;
    let reportValue = 0;
    let currentStock = 0;
    let stockDiff = 0;
    let stockValue = 0;
    let countedCount = 0;

    for (const r of filteredRows) {
      reportUnits += r.item.units;
      reportValue += r.item.curStkValue;
      currentStock += r.currentStock;
      stockDiff += r.stockDiff;
      stockValue += r.stockValue;
      if (r.isCounted) countedCount++;
    }

    return {
      reportUnits,
      reportValue,
      currentStock,
      stockDiff,
      stockValue,
      countedCount,
    };
  }, [filteredRows]);

  const handleDownloadXls = () => {
    setExportStatus('XLS REPORT GENERATE HO RAHA HE...');
    setTimeout(() => {
      downloadXlsReport(report, filteredRows);
      setExportStatus('XLS REPORT DOWNLOAD COMPLETE!');
      setTimeout(() => setExportStatus(''), 2500);
    }, 30);
  };

  const handleDownloadPdf = () => {
    setExportStatus('PDF REPORT GENERATE HO RAHA HE...');
    setTimeout(() => {
      downloadPdfReport(report, filteredRows);
      setExportStatus('PDF REPORT DOWNLOAD COMPLETE!');
      setTimeout(() => setExportStatus(''), 2500);
    }, 30);
  };

  const handleCsvChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await onUploadNewCsv(file);
    setExportStatus(`NEW CSV LOADED: ${file.name}`);
    setTimeout(() => setExportStatus(''), 2500);
    e.target.value = '';
  };

  return (
    <div className="flex flex-col gap-[7px] bg-white text-black">
      {/* GRAND SUMMARY BAR (30% SMALLER, 5PT GAP, ZERO INTERNAL PADDING, 10PX BOLD) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-[7px] text-center">
        <div className="bg-sky-200 text-black p-0 min-h-[34px] flex flex-col justify-center border border-black">
          <div className="text-[11px] leading-tight">RPT:{formatInt(totals.reportUnits)}</div>
          <div className="font-mono-num text-[11px] leading-tight">₹{formatCurrency(totals.reportValue)}</div>
        </div>
        <div className="bg-emerald-200 text-black p-0 min-h-[34px] flex flex-col justify-center border border-black">
          <div className="text-[11px] leading-tight">LIVE:{formatInt(totals.currentStock)}</div>
          <div className="font-mono-num text-[11px] leading-tight">
            {totals.countedCount}/{filteredRows.length}
          </div>
        </div>
        <div
          className={`p-0 min-h-[34px] flex flex-col justify-center border border-black text-black ${
            totals.stockDiff < 0 ? 'bg-rose-300' : 'bg-teal-200'
          }`}
        >
          <div className="text-[11px] leading-tight">DIFF</div>
          <div className="font-mono-num text-[11px] leading-tight">
            {totals.stockDiff > 0 ? `+${formatInt(totals.stockDiff)}` : formatInt(totals.stockDiff)}
          </div>
        </div>
        <div className="bg-amber-300 text-black p-0 min-h-[34px] flex flex-col justify-center border border-black">
          <div className="text-[11px] leading-tight">VAL(PUR)</div>
          <div className="font-mono-num text-[11px] leading-tight">₹{formatCurrency(totals.stockValue)}</div>
        </div>
      </div>

      {/* XLS + PDF DOWNLOAD + UPLOAD NEW CSV BAR (30% SMALLER, 5PT GAP, ZERO INTERNAL PADDING) */}
      <div className="grid grid-cols-12 gap-[7px]">
        <button
          type="button"
          onClick={handleDownloadXls}
          className="col-span-5 min-h-[30px] p-0 bg-emerald-300 text-black flex items-center justify-center gap-1 text-[11px] font-bold uppercase border border-black active:bg-emerald-200"
        >
          <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
          <span>XLS DOWNLOAD</span>
        </button>
        <button
          type="button"
          onClick={handleDownloadPdf}
          className="col-span-5 min-h-[30px] p-0 bg-rose-300 text-black flex items-center justify-center gap-1 text-[11px] font-bold uppercase border border-black active:bg-rose-200"
        >
          <FileText className="w-3.5 h-3.5 shrink-0" />
          <span>PDF DOWNLOAD</span>
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="col-span-2 min-h-[30px] p-0 bg-violet-300 text-black border border-black flex items-center justify-center gap-0.5 text-[11px] font-bold uppercase active:bg-violet-200"
          title="Load updated CSV file"
        >
          <Upload className="w-3 h-3" />
          <span>CSV</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          onChange={handleCsvChange}
          className="hidden"
        />
      </div>

      {exportStatus && (
        <div className="bg-amber-300 text-black p-0 min-h-[22px] flex items-center justify-center text-[11px] font-bold uppercase border border-black">
          {exportStatus}
        </div>
      )}

      {/* FILTER BAR: ALL / COUNTED ONLY / DIFF ONLY (5PT GAP, ZERO INTERNAL PADDING) */}
      <div className="grid grid-cols-3 gap-[7px]">
        {(
          [
            {id: 'ALL', label: 'ALL ITEMS', cls: 'bg-white text-black'},
            {id: 'COUNTED', label: 'SAVED ONLY', cls: 'bg-emerald-200 text-black'},
            {id: 'DIFF', label: 'DIFF ONLY', cls: 'bg-orange-200 text-black'},
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterMode(tab.id)}
            className={`min-h-[26px] p-0 text-[11px] font-bold uppercase border border-black ${
              filterMode === tab.id ? 'bg-amber-300 text-black ring-2 ring-inset ring-black' : tab.cls
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-12 gap-[7px]">
        <div className="col-span-8 flex items-center bg-white text-black border border-black">
          <Search className="w-3.5 h-3.5 mx-1 text-black shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="SEARCH REPORT / BOX NO..."
            className="w-full min-h-[26px] p-0 bg-white text-black text-[11px] font-bold uppercase outline-none"
          />
        </div>
        <select
          value={selectedDivision}
          onChange={(e) => setSelectedDivision(e.target.value)}
          aria-label="Filter report division"
          className="col-span-4 min-h-[26px] p-0 bg-violet-200 text-black text-[11px] font-bold uppercase outline-none border border-black text-center"
        >
          <option value="ALL">DIV: ALL</option>
          {divisions.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>

      {/* REPORT TABLE PREVIEW */}
      <div className="overflow-x-auto bg-white text-black border border-black">
        <table className="w-full border-collapse text-[11px] font-bold whitespace-nowrap">
          <thead>
            <tr className="bg-amber-300 text-black">
              <th className="border border-black px-1 py-0.5 text-left">SR</th>
              <th className="border border-black px-1 py-0.5 text-left">DIV</th>
              <th className="border border-black px-1 py-0.5 text-left">SKU7</th>
              <th className="border border-black px-1 py-0.5 text-left">PRODUCT NAME</th>
              <th className="border border-black px-1 py-0.5 text-left">LOCATION</th>
              <th className="border border-black px-1 py-0.5 text-left">PKM</th>
              <th className="border border-black px-1 py-0.5 text-left">BATCH</th>
              <th className="border border-black px-1 py-0.5 text-right">UPC</th>
              <th className="border border-black px-1 py-0.5 text-right">UNITS</th>
              <th className="border border-black px-1 py-0.5 text-right">PUR.RATE</th>
              <th className="border border-black px-1 py-0.5 text-right">MRP</th>
              <th className="border border-black px-1 py-0.5 text-right">CUR.STK VAL</th>
              <th className="border border-black px-1 py-0.5 text-center bg-yellow-300 text-black">
                BOX NO
              </th>
              <th className="border border-black px-1 py-0.5 text-right bg-emerald-300 text-black">
                CURRENT STOCK
              </th>
              <th className="border border-black px-1 py-0.5 text-right bg-orange-300 text-black">
                STOCK DIFF
              </th>
              <th className="border border-black px-1 py-0.5 text-right bg-sky-300 text-black">
                STOCK VALUE
              </th>
            </tr>
          </thead>
          <tbody>
            {filteredRows.slice(0, 200).map((r) => (
              <tr
                key={r.item.id}
                className={r.isCounted ? 'bg-emerald-50 text-black' : 'bg-white text-black'}
              >
                <td className="border border-black px-1 py-0.5 font-mono-num">{r.item.srNo}</td>
                <td className="border border-black px-1 py-0.5">{r.item.division}</td>
                <td className="border border-black px-1 py-0.5 font-mono-num">{r.item.sku7}</td>
                <td className="border border-black px-1 py-0.5 max-w-[160px] truncate">
                  {r.item.productName}
                </td>
                <td className="border border-black px-1 py-0.5">{r.item.location}</td>
                <td className="border border-black px-1 py-0.5 font-mono-num">{r.item.pkm}</td>
                <td className="border border-black px-1 py-0.5 font-mono-num">{r.item.batchCode}</td>
                <td className="border border-black px-1 py-0.5 text-right font-mono-num">{r.item.upc}</td>
                <td className="border border-black px-1 py-0.5 text-right font-mono-num">{r.item.units}</td>
                <td className="border border-black px-1 py-0.5 text-right font-mono-num">
                  {r.item.purRate.toFixed(2)}
                </td>
                <td className="border border-black px-1 py-0.5 text-right font-mono-num">
                  {r.item.mrp.toFixed(2)}
                </td>
                <td className="border border-black px-1 py-0.5 text-right font-mono-num">
                  {r.item.curStkValue.toFixed(2)}
                </td>
                <td className="border border-black px-1 py-0.5 text-center font-mono-num bg-yellow-100 text-black">
                  {r.boxNo ? `#${r.boxNo}` : '-'}
                </td>
                <td className="border border-black px-1 py-0.5 text-right font-mono-num bg-emerald-100 text-black">
                  {r.currentStock}
                </td>
                <td
                  className={`border border-black px-1 py-0.5 text-right font-mono-num text-black ${
                    r.stockDiff < 0
                      ? 'bg-rose-200'
                      : r.stockDiff > 0
                      ? 'bg-emerald-200'
                      : 'bg-white'
                  }`}
                >
                  {r.stockDiff > 0 ? `+${r.stockDiff}` : r.stockDiff}
                </td>
                <td className="border border-black px-1 py-0.5 text-right font-mono-num bg-sky-100 text-black">
                  {r.stockValue.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-amber-300 text-black font-bold">
              <td colSpan={8} className="border border-black px-1 py-0.5 text-right">
                GRAND TOTAL ({filteredRows.length})
              </td>
              <td className="border border-black px-1 py-0.5 text-right font-mono-num">
                {formatInt(totals.reportUnits)}
              </td>
              <td className="border border-black px-1 py-0.5" colSpan={2} />
              <td className="border border-black px-1 py-0.5 text-right font-mono-num">
                {formatCurrency(totals.reportValue)}
              </td>
              <td className="border border-black px-1 py-0.5 text-center bg-yellow-300">-</td>
              <td className="border border-black px-1 py-0.5 text-right font-mono-num bg-emerald-300">
                {formatInt(totals.currentStock)}
              </td>
              <td className="border border-black px-1 py-0.5 text-right font-mono-num bg-orange-300">
                {totals.stockDiff > 0 ? `+${formatInt(totals.stockDiff)}` : formatInt(totals.stockDiff)}
              </td>
              <td className="border border-black px-1 py-0.5 text-right font-mono-num bg-sky-300">
                {formatCurrency(totals.stockValue)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      {filteredRows.length > 200 && (
        <div className="bg-amber-200 text-black p-0 min-h-[22px] flex items-center justify-center text-[11px] font-bold uppercase border border-black">
          PREVIEW 200 OF {filteredRows.length} — XLS &amp; PDF ME SABHI EXPORT HONGE
        </div>
      )}
    </div>
  );
}
