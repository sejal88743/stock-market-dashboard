import {
  Barcode,
  Box,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MapPin,
  PackageCheck,
  QrCode,
  Save,
  Search,
  X,
} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {BarcodeMapping, LiveStockEntry, StockItem} from '../types/stock';
import {findExistingEntryForItem, resolveBoxNoForItem} from '../utils/packingNo';
import {
  calculateCasePsc,
  calculateStockValue,
  calculateTotalUnits,
  formatCurrency,
  formatInt,
} from '../utils/stockMath';

interface StockEntryViewProps {
  items: StockItem[];
  divisions: string[];
  liveEntries: Record<string, LiveStockEntry>;
  barcodeMappings: Record<string, BarcodeMapping>;
  selectedItemId: string;
  onSelectItemId: (id: string) => void;
  onSaveLiveStock: (
    item: StockItem,
    liveCase: number,
    livePsc: number,
    boxNo: number,
  ) => void;
  onOpenScanner: () => void;
  barcodeMatchBanner: {productName: string; barcode: string; imageDataUrl?: string} | null;
  onDismissBarcodeBanner: () => void;
}

const DIVISION_COLORS: Record<string, {active: string; idle: string}> = {
  ALL: {active: 'bg-amber-300 text-black ring-2 ring-inset ring-black', idle: 'bg-white text-black'},
  PP: {active: 'bg-violet-400 text-black ring-2 ring-inset ring-black', idle: 'bg-violet-200 text-black'},
  DETS: {active: 'bg-sky-400 text-black ring-2 ring-inset ring-black', idle: 'bg-sky-200 text-black'},
  BEVS: {active: 'bg-emerald-400 text-black ring-2 ring-inset ring-black', idle: 'bg-emerald-200 text-black'},
  CPD: {active: 'bg-orange-400 text-black ring-2 ring-inset ring-black', idle: 'bg-orange-200 text-black'},
  HFD: {active: 'bg-pink-400 text-black ring-2 ring-inset ring-black', idle: 'bg-pink-200 text-black'},
};

function getDivisionStyle(div: string, isActive: boolean): string {
  const preset = DIVISION_COLORS[div];
  if (preset) return isActive ? preset.active : preset.idle;
  return isActive
    ? 'bg-cyan-400 text-black ring-2 ring-inset ring-black'
    : 'bg-cyan-200 text-black';
}

function matchesSearchQuery(item: StockItem, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;

  const normalizedMrp = q.replace(/^(?:mrp\s*[:=]?\s*|₹\s*|rs\.?\s*)/i, '').trim();
  if (/^\d+(?:\.\d*)?$/.test(normalizedMrp)) {
    const targetMrp = Number.parseFloat(normalizedMrp);
    if (!Number.isNaN(targetMrp)) {
      return Math.abs(item.mrp - targetMrp) < 0.001;
    }
  }

  return (
    item.productName.toLowerCase().includes(q) ||
    item.sku7.toLowerCase().includes(q) ||
    item.basepackCode.toLowerCase().includes(q) ||
    item.batchCode.toLowerCase().includes(q) ||
    item.location.toLowerCase().includes(q)
  );
}

export function StockEntryView({
  items,
  divisions,
  liveEntries,
  barcodeMappings,
  selectedItemId,
  onSelectItemId,
  onSaveLiveStock,
  onOpenScanner,
  barcodeMatchBanner,
  onDismissBarcodeBanner,
}: StockEntryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLocation, setSelectedLocation] = useState('ALL');
  const [selectedDivision, setSelectedDivision] = useState('ALL');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');

  const [caseInput, setCaseInput] = useState<string>('0');
  const [pscInput, setPscInput] = useState<string>('0');
  const [boxNoInput, setBoxNoInput] = useState<string>('1');
  const [saveToast, setSaveToast] = useState<string>('');

  const locations = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      if (item.location) {
        counts.set(item.location, (counts.get(item.location) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries()).map(([name, count]) => ({name, count}));
  }, [items]);

  useEffect(() => {
    if (!barcodeMatchBanner) return;
    const matched = items.find((it) => it.id === selectedItemId);
    if (matched) {
      if (selectedLocation !== 'ALL' && matched.location !== selectedLocation) {
        setSelectedLocation(matched.location);
      }
      if (selectedDivision !== 'ALL' && matched.division !== selectedDivision) {
        setSelectedDivision('ALL');
      }
    }
  }, [barcodeMatchBanner]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (selectedLocation !== 'ALL' && item.location !== selectedLocation) {
        return false;
      }
      if (selectedDivision !== 'ALL' && item.division !== selectedDivision) {
        return false;
      }
      return matchesSearchQuery(item, searchQuery);
    });
  }, [items, searchQuery, selectedLocation, selectedDivision]);

  const currentItem = useMemo(() => {
    return (
      filteredItems.find((it) => it.id === selectedItemId) ??
      filteredItems[0] ??
      null
    );
  }, [filteredItems, selectedItemId]);

  useEffect(() => {
    if (!currentItem) return;
    const saved = findExistingEntryForItem(currentItem, liveEntries);
    if (saved) {
      setCaseInput(String(saved.liveCase));
      setPscInput(String(saved.livePsc));
    } else {
      setCaseInput('0');
      setPscInput('0');
    }
    const resolved = resolveBoxNoForItem(currentItem, liveEntries);
    setBoxNoInput(String(resolved.boxNo));
  }, [currentItem?.id, liveEntries]);

  const currentIndex = useMemo(() => {
    if (!currentItem) return -1;
    return filteredItems.findIndex((it) => it.id === currentItem.id);
  }, [filteredItems, currentItem]);

  const linkedBarcode = useMemo(() => {
    if (!currentItem) return null;
    const allMaps = Object.values(barcodeMappings);
    return (
      allMaps.find((m) => m.itemId === currentItem.id) ||
      allMaps.find((m) => m.sku7 && m.sku7 === currentItem.sku7) ||
      null
    );
  }, [barcodeMappings, currentItem]);

  const reportBreakdown = useMemo(() => {
    if (!currentItem) return {cases: 0, psc: 0};
    return calculateCasePsc(currentItem.units, currentItem.upc);
  }, [currentItem]);

  const existingEntry = useMemo(
    () => (currentItem ? findExistingEntryForItem(currentItem, liveEntries) : undefined),
    [currentItem, liveEntries],
  );
  const isAlreadySaved = Boolean(existingEntry);

  const numericCase = Math.max(0, Number.parseInt(caseInput || '0', 10) || 0);
  const numericPsc = Math.max(0, Number.parseInt(pscInput || '0', 10) || 0);
  const parsedBoxNo = Number.parseInt(boxNoInput || '1', 10);
  const validBoxNo = Number.isFinite(parsedBoxNo)
    ? Math.min(1000, Math.max(1, parsedBoxNo))
    : 1;

  const liveUnits = currentItem
    ? calculateTotalUnits(numericCase, numericPsc, currentItem.upc)
    : 0;
  const stockDiff = currentItem ? liveUnits - currentItem.units : 0;
  const liveStockValue = currentItem
    ? calculateStockValue(liveUnits, currentItem.purRate)
    : 0;

  const handleSave = () => {
    if (!currentItem) return;
    const finalBoxNo = existingEntry
      ? existingEntry.boxNo >= 1
        ? validBoxNo
        : existingEntry.boxNo
      : validBoxNo;
    setBoxNoInput(String(finalBoxNo));
    onSaveLiveStock(currentItem, numericCase, numericPsc, finalBoxNo);
    setSaveToast(
      isAlreadySaved
        ? `UPDATED BOX #${finalBoxNo}: ${currentItem.productName} (${liveUnits} PCS)`
        : `SAVED BOX #${finalBoxNo}: ${currentItem.productName} (${liveUnits} PCS)`,
    );
    setTimeout(() => setSaveToast(''), 3000);
  };

  const handlePrevNext = (dir: -1 | 1) => {
    if (filteredItems.length === 0) return;
    const idx = currentIndex >= 0 ? currentIndex : 0;
    const nextIdx = (idx + dir + filteredItems.length) % filteredItems.length;
    onSelectItemId(filteredItems[nextIdx].id);
  };

  const pickerItems = useMemo(() => {
    const base = filteredItems;
    if (!pickerSearch.trim()) return base.slice(0, 120);
    return base.filter((it) => matchesSearchQuery(it, pickerSearch)).slice(0, 120);
  }, [filteredItems, pickerSearch]);

  const allDivisions = useMemo(() => ['ALL', ...divisions], [divisions]);
  const savedCount = useMemo(() => Object.keys(liveEntries).length, [liveEntries]);

  return (
    <div className="flex flex-col gap-[7px] bg-white text-black">
      {/* 1. VERY TOP: MANUAL LOCATION SELECTOR (COMPACT 30% SMALLER, ZERO INTERNAL PADDING, 10PX BOLD) */}
      <div className="grid grid-cols-12 gap-[7px] bg-white text-black">
        <div className="col-span-5 flex items-center justify-center gap-1 bg-sky-300 text-black p-0 min-h-[28px] border border-black">
          <MapPin className="w-3 h-3 shrink-0" />
          <span className="text-[11px] font-bold uppercase leading-snug">
            LOCATION
          </span>
        </div>
        <select
          value={selectedLocation}
          onChange={(e) => {
            const nextLoc = e.target.value;
            setSelectedLocation(nextLoc);
            const firstMatch = items.find(
              (it) =>
                (nextLoc === 'ALL' || it.location === nextLoc) &&
                (selectedDivision === 'ALL' || it.division === selectedDivision),
            );
            if (firstMatch) {
              onSelectItemId(firstMatch.id);
            }
          }}
          aria-label="Select Godown Location"
          className="col-span-7 min-h-[28px] p-0 bg-amber-300 text-black text-[11px] font-bold uppercase outline-none border border-black text-center"
        >
          <option value="ALL">ALL LOCATIONS ({items.length})</option>
          {locations.map((loc) => (
            <option key={loc.name} value={loc.name}>
              {loc.name} ({loc.count})
            </option>
          ))}
        </select>
      </div>

      {/* TOP SEARCH BAR + RESULT COUNT (COMPACT, 5PT GAP, ZERO INTERNAL PADDING, 10PX BOLD) */}
      <div className="flex items-stretch gap-[7px] bg-white text-black">
        <div className="flex items-center justify-center bg-sky-300 text-black p-0 min-w-[28px] min-h-[28px] border border-black shrink-0">
          <Search className="w-3.5 h-3.5" />
        </div>
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="PRODUCT FIND (NAME / MRP)..."
          className="w-full min-h-[28px] p-0 px-1 bg-white text-black [font-family:Verdana] text-[14px] font-bold uppercase outline-none border border-black placeholder:text-neutral-600"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="min-w-[28px] min-h-[28px] p-0 bg-rose-300 text-black border border-black flex items-center justify-center shrink-0"
            aria-label="Clear search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        <div className="bg-amber-300 text-black p-0 min-w-[44px] min-h-[28px] flex items-center justify-center text-[11px] font-bold leading-snug border border-black shrink-0">
          <span className="font-mono-num">{filteredItems.length}</span>
        </div>
      </div>

      {/* DIVISION FILTER STRIP (COMPACT, 5PT GAP, ZERO INTERNAL PADDING, 10PX BOLD) */}
      <div
        className="grid gap-[7px]"
        style={{gridTemplateColumns: `repeat(${allDivisions.length}, minmax(0, 1fr))`}}
      >
        {allDivisions.map((div) => {
          const active = selectedDivision === div;
          return (
            <button
              key={div}
              type="button"
              onClick={() => setSelectedDivision(div)}
              className={`min-h-[26px] p-0 text-[11px] font-bold uppercase border border-black ${getDivisionStyle(
                div,
                active,
              )}`}
            >
              {div}
            </button>
          );
        })}
      </div>

      {/* BARCODE AUTO-MATCH BANNER */}
      {barcodeMatchBanner && (
        <div className="flex items-center justify-between gap-[7px] bg-emerald-300 text-black border border-black">
          <div className="flex items-center gap-1 min-w-0 p-0">
            {barcodeMatchBanner.imageDataUrl && (
              <img
                src={barcodeMatchBanner.imageDataUrl}
                alt="Matched Barcode"
                className="w-6 h-6 object-cover border-r border-black shrink-0"
              />
            )}
            <div className="min-w-0 text-[11px] font-bold truncate px-1">
              {barcodeMatchBanner.barcode}: {barcodeMatchBanner.productName}
            </div>
          </div>
          <button
            type="button"
            onClick={onDismissBarcodeBanner}
            className="min-w-[26px] min-h-[26px] p-0 bg-amber-300 text-black border-l border-black flex items-center justify-center shrink-0"
            aria-label="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* SAVE TOAST FEEDBACK */}
      {saveToast && (
        <div className="bg-lime-300 text-black p-0 min-h-[24px] text-[11px] font-bold uppercase flex items-center justify-center gap-1 border border-black">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{saveToast}</span>
        </div>
      )}

      {/* MAIN 4-ROW GODOWN STOCK CARD (30% SMALLER, COMPACT, 5PT GAP, ZERO INTERNAL PADDING, 10PX BOLD) */}
      {currentItem ? (
        <div className="flex flex-col gap-[7px]">
          {/* ROW 1: PRODUCT NAME SELECTION | MRP */}
          <div className="grid grid-cols-12 gap-[7px]">
            {/* Product Name Selection (cols 1-8) */}
            <div className="col-span-8 flex flex-col bg-amber-200 text-black border border-black p-0 ml-[0px] mr-[-28px] mt-[0px] mb-[-1px]">
              <div className="flex items-center justify-between bg-amber-300 text-black p-0 px-1 min-h-[16px] text-[11px] font-bold uppercase border-b border-black">
                <span>1.PRODUCT({currentItem.division})</span>
                <span className="font-mono-num">
                  {currentIndex >= 0 ? `${currentIndex + 1}/${filteredItems.length}` : '0/0'}
                </span>
              </div>
              <div className="flex items-stretch gap-[7px] p-0 flex-1 bg-amber-200">
                <button
                  type="button"
                  onClick={() => handlePrevNext(-1)}
                  className="min-w-[22px] min-h-[28px] p-0 bg-white text-black border-r border-black flex items-center justify-center shrink-0 active:bg-amber-100"
                  aria-label="Previous product"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPickerSearch('');
                    setPickerOpen(true);
                  }}
                  className="flex-1 min-h-[28px] p-0 text-left flex items-center justify-between bg-amber-100 text-black active:bg-amber-50 min-w-0"
                >
                  <span className="text-[11px] [font-family:Verdana] font-bold leading-tight line-clamp-2 break-words">
                    {currentItem.productName}
                  </span>
                  <ChevronDown className="w-3 h-3 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => handlePrevNext(1)}
                  className="min-w-[22px] min-h-[28px] p-0 bg-white text-black border-l border-black flex items-center justify-center shrink-0 active:bg-amber-100"
                  aria-label="Next product"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* MRP (cols 9-12) */}
            <div className="col-span-4 flex flex-col bg-emerald-200 text-black border border-black pt-0 pb-[0px] pr-[1px] pl-[0px] ml-[22px]">
              <div className="bg-emerald-300 text-black p-0 min-h-[16px] text-[11px] font-bold uppercase text-center border-b border-black">
                MRP
              </div>
              <div className="w-[87px] h-[24px] flex items-center justify-center p-0 font-mono-num text-[18px] leading-none font-bold">
                ₹{currentItem.mrp.toFixed(2)}
              </div>
            </div>
          </div>

          {/* ROW 2: PKM | BATCH CODE | UPC */}
          <div className="grid grid-cols-3 gap-[7px]">
            <div className="flex flex-col bg-violet-200 text-black border border-black p-0">
              <div className="bg-violet-300 text-black p-0 min-h-[16px] text-[11px] font-bold uppercase text-center border-b border-black">
                PKM
              </div>
              <div className="min-h-[24px] p-0 flex items-center justify-center font-mono-num text-[15px] font-bold">
                {currentItem.pkm || '-'}
              </div>
            </div>

            <div className="flex flex-col bg-pink-200 text-black border border-black p-0">
              <div className="bg-pink-300 text-black p-0 min-h-[16px] text-[11px] font-bold uppercase text-center border-b border-black">
                BATCH CODE
              </div>
              <div className="min-h-[24px] p-0 flex items-center justify-center tabular-nums [font-family:Verdana] text-[14px] font-bold truncate">
                {currentItem.batchCode || '-'}
              </div>
            </div>

            <div className="flex flex-col bg-orange-200 text-black border border-black p-0">
              <div className="bg-orange-300 text-black p-0 min-h-[16px] text-[11px] font-bold uppercase text-center border-b border-black">
                UPC (PKD)
              </div>
              <div className="min-h-[24px] p-0 flex items-center justify-center tabular-nums [font-family:Verdana] text-[14px] font-bold">
                {currentItem.upc}
              </div>
            </div>
          </div>

          {/* ROW 3: REPORT STOCK — CASE & PSC (RED FONT, ZERO INTERNAL PADDING, 10PX BOLD) */}
          <div className="grid grid-cols-2 gap-[7px]">
            <div className="flex flex-col bg-white text-red-600 border border-black p-0">
              <div className="bg-cyan-200 text-red-700 p-0 px-1 min-h-[16px] text-[11px] font-bold uppercase flex items-center justify-between border-b border-black">
                <span>REPORT CASE</span>
                <span className="font-mono-num">U:{currentItem.units}</span>
              </div>
              <div className="min-h-[28px] p-0 flex items-center justify-center tabular-nums [font-family:Verdana] text-[18px] font-bold text-red-600">
                {reportBreakdown.cases}
              </div>
            </div>

            <div className="flex flex-col bg-white text-red-600 border border-black p-0">
              <div className="bg-teal-200 text-red-700 p-0 px-1 min-h-[16px] text-[11px] font-bold uppercase flex items-center justify-between border-b border-black">
                <span>REPORT PSC</span>
                <span className="font-mono-num">₹{currentItem.purRate.toFixed(2)}</span>
              </div>
              <div className="min-h-[28px] p-0 flex items-center justify-center tabular-nums [font-family:Verdana] text-[18px] font-bold text-red-600">
                {reportBreakdown.psc}
              </div>
            </div>
          </div>

          {/* ROW 4: LIVE GODOWN STOCK INPUT — CASE & PSC (DIRECT NUMERIC KEYBOARD, ZERO INTERNAL PADDING, 10PX BOLD) */}
          <div className="grid grid-cols-2 gap-[7px]">
            <div className="flex flex-col bg-lime-200 text-black border border-black p-0">
              <div className="bg-lime-300 text-black p-0 px-1 min-h-[16px] text-[11px] font-bold uppercase flex items-center justify-between border-b border-black">
                <span>GODOWN CASE</span>
                <span>{isAlreadySaved ? 'UPD' : 'ADD'}</span>
              </div>
              <input
                type="number"
                inputMode="numeric"
                pattern="[0-9]*"
                min={0}
                value={caseInput}
                onFocus={(e) => e.target.select()}
                onBlur={() => {
                  if (caseInput.trim() === '') setCaseInput('0');
                }}
                onChange={(e) => setCaseInput(e.target.value)}
                aria-label="Godown Case"
                className="w-full min-h-[30px] p-0 bg-white text-black text-center tabular-nums [font-family:Verdana] text-[15px] font-bold outline-none"
              />
            </div>

            <div className="flex flex-col bg-yellow-200 text-black border border-black p-0">
              <div className="bg-yellow-300 text-black p-0 px-1 min-h-[16px] text-[11px] font-bold uppercase flex items-center justify-between border-b border-black">
                <span>GODOWN PSC</span>
                <span>{isAlreadySaved ? 'UPD' : 'ADD'}</span>
              </div>
              <input
                type="number"
                inputMode="numeric"
                pattern="[0-9]*"
                min={0}
                value={pscInput}
                onFocus={(e) => e.target.select()}
                onBlur={() => {
                  if (pscInput.trim() === '') setPscInput('0');
                }}
                onChange={(e) => setPscInput(e.target.value)}
                aria-label="Godown Psc"
                className="w-full min-h-[30px] p-0 bg-white text-black text-center tabular-nums [font-family:Verdana] text-[15px] font-bold outline-none"
              />
            </div>
          </div>

          {/* PACKING / BOX NO BAR (1 TO 1000, COMPACT, ZERO INTERNAL PADDING, 10PX BOLD) */}
          <div className="grid grid-cols-12 gap-[7px] bg-white text-black">
            <div className="col-span-7 flex items-center justify-center gap-1 bg-amber-300 text-black p-0 min-h-[28px] border border-black">
              <Box className="w-3.5 h-3.5 shrink-0" />
              <span className="text-[14px] font-bold uppercase truncate">
                {isAlreadySaved ? `BOX #${existingEntry?.boxNo} (SAVED)` : `BOX NO (1-1000)`}
              </span>
            </div>
            <div className="col-span-5 flex items-stretch gap-[7px] bg-white text-black">
              <span className="bg-amber-200 text-black p-0 min-w-[22px] flex items-center justify-center text-[11px] font-bold border border-black">
                #
              </span>
              <input
                type="number"
                inputMode="numeric"
                pattern="[0-9]*"
                min={1}
                max={1000}
                value={boxNoInput}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setBoxNoInput(e.target.value)}
                aria-label="Packing or Box Number 1 to 1000"
                className="w-full min-h-[28px] p-0 bg-white text-black text-center tabular-nums [font-family:Verdana] text-[17px] font-bold outline-none border border-black"
              />
            </div>
          </div>

          {/* LIVE CALCULATION SUMMARY STRIP (COMPACT, ZERO INTERNAL PADDING, 10PX BOLD) */}
          <div className="grid grid-cols-3 gap-[7px] text-center">
            <div className="bg-sky-200 text-black p-0 min-h-[26px] flex flex-col justify-center border border-black">
              <div className="text-[15px] leading-tight">LIVE:{formatInt(liveUnits)}</div>
            </div>
            <div
              className={`p-0 min-h-[26px] flex flex-col justify-center border border-black text-black ${
                stockDiff < 0
                  ? 'bg-rose-300'
                  : stockDiff > 0
                  ? 'bg-emerald-300'
                  : 'bg-white'
              }`}
            >
              <div className="text-[15px] leading-tight">
                DIFF:{stockDiff > 0 ? `+${stockDiff}` : stockDiff}
              </div>
            </div>
            <div className="bg-cyan-200 text-black p-0 min-h-[26px] flex flex-col justify-center border border-black">
              <div className="text-[15px] leading-tight">₹{formatCurrency(liveStockValue)}</div>
            </div>
          </div>

          {/* ACTION BUTTONS: SAVE + BARCODE SCANNER (30% SMALLER, 5PT GAP, ZERO INTERNAL PADDING, 10PX BOLD) */}
          <div className="grid grid-cols-2 gap-[7px]">
            <button
              type="button"
              onClick={handleSave}
              className={`min-h-[32px] p-0 flex items-center justify-center gap-1 text-[11px] font-bold uppercase text-black border border-black active:opacity-90 ${
                isAlreadySaved ? 'bg-emerald-400' : 'bg-lime-400'
              }`}
            >
              <Save className="w-3.5 h-3.5 shrink-0" />
              <span className="[font-family:Verdana] text-[14px]">
                {isAlreadySaved ? `UPDATE (BOX #${validBoxNo})` : `SAVE (BOX #${validBoxNo})`}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenScanner}
              className="min-h-[32px] p-0 bg-rose-300 text-black border border-black flex items-center justify-center gap-1 text-[11px] font-bold uppercase active:opacity-90"
            >
              <QrCode className="w-3.5 h-3.5 shrink-0" />
              <span className="text-[14px]">BARCODE SCANNER</span>
            </button>
          </div>

          {/* LINKED BARCODE PREVIEW STRIP IF SAVED */}
          {linkedBarcode && (
            <div className="flex items-center justify-between bg-amber-100 text-black border border-black p-0 min-h-[24px]">
              <div className="flex items-center gap-1 min-w-0 px-1">
                <Barcode className="w-3.5 h-3.5 shrink-0" />
                <span className="text-[11px] font-bold truncate">
                  BARCODE: {linkedBarcode.barcode}
                </span>
              </div>
              {linkedBarcode.imageDataUrl && (
                <img
                  src={linkedBarcode.imageDataUrl}
                  alt="Saved Barcode"
                  className="h-6 w-12 object-cover border-l border-black shrink-0"
                />
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-rose-300 text-black p-0 min-h-[28px] flex items-center justify-center text-[11px] font-bold uppercase border border-black">
          KOI PRODUCT MATCH NAHI HUA — LOCATION YA SEARCH CHANGE KAREIN.
        </div>
      )}

      {/* PRODUCT FIND LIST HEADER */}
      <div className="flex items-center justify-between bg-sky-200 text-black p-0 px-1 min-h-[22px] [font-family:'Times_New_Roman'] text-[13px] font-bold uppercase border border-black">
        <span className="flex items-center gap-1 [font-family:'Times_New_Roman'] text-[13px]">
          <PackageCheck className="w-3 h-3" />
          PRODUCT FIND ({filteredItems.length})
        </span>
        <span className="font-mono-num">
          SAVED:{savedCount}/{items.length}
        </span>
      </div>

      {/* PRODUCT FIND LIST: ONLY PRODUCT NAME + MRP, COMPACT 26PX, 12PX FONT, ZERO INTERNAL PADDING */}
      <div className="flex flex-col gap-[7px] bg-white text-black">
        {filteredItems.slice(0, 120).map((item) => {
          const isSelected = currentItem?.id === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectItemId(item.id)}
              className={`w-full text-left p-0 px-1 flex items-center justify-between min-h-[26px] text-black border border-black [font-family:Verdana] text-[12px] ${
                isSelected ? 'bg-amber-300' : 'bg-white hover:bg-sky-100'
              }`}
            >
              <span className="[font-family:Verdana] text-[12px] font-bold truncate pr-1">
                {item.productName}
              </span>
              <span className="tabular-nums [font-family:Verdana] text-[12px] font-bold shrink-0">
                MRP:₹{item.mrp.toFixed(2)}
              </span>
            </button>
          );
        })}
        {filteredItems.length > 120 && (
          <div className="bg-amber-200 text-black p-0 min-h-[24px] flex items-center justify-center text-[11px] font-bold uppercase border border-black">
            120 OF {filteredItems.length} — SEARCH USE KAREIN
          </div>
        )}
      </div>

      {/* PRODUCT SELECTION SHEET MODAL: TOP-ALIGNED ABOVE MOBILE KEYBOARD, ONLY PRODUCT NAME + MRP */}
      {pickerOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-start justify-center p-[7px]">
          <div className="w-full max-w-lg bg-white text-black border-2 border-black max-h-[56vh] flex flex-col gap-[7px] p-[7px]">
            <div className="flex items-center justify-between gap-[7px] bg-amber-300 text-black min-h-[28px] border border-black">
              <span className="px-1 text-[11px] font-bold uppercase">
                PRODUCT FIND ({filteredItems.length})
              </span>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="min-w-[28px] min-h-[28px] p-0 bg-rose-300 text-black border-l border-black flex items-center justify-center"
                aria-label="Close product list"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center bg-white text-black border border-black">
              <Search className="w-3.5 h-3.5 mx-1 text-black shrink-0" />
              <input
                type="text"
                autoFocus
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="PRODUCT NAME / MRP FIND..."
                className="w-full min-h-[28px] p-0 bg-white text-black text-[11px] font-bold uppercase outline-none"
              />
            </div>
            <div className="overflow-y-auto flex-1 flex flex-col gap-[7px] bg-white text-black">
              {pickerItems.map((it) => {
                const active = it.id === currentItem?.id;
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => {
                      onSelectItemId(it.id);
                      setPickerOpen(false);
                    }}
                    className={`w-full text-left p-0 px-1 flex items-center justify-between min-h-[28px] text-black border border-black shrink-0 ${
                      active ? 'bg-amber-300' : 'bg-white hover:bg-sky-100'
                    }`}
                  >
                    <span className="[font-family:Verdana] text-[12px] font-bold truncate pr-1">
                      {it.productName}
                    </span>
                    <span className="tabular-nums [font-family:Verdana] text-[12px] font-bold shrink-0">
                      MRP:₹{it.mrp.toFixed(2)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
