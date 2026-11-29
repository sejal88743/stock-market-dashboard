import {Html5Qrcode} from 'html5-qrcode';
import {Camera, Check, ImagePlus, Link2, Search, Upload, X} from 'lucide-react';
import {ChangeEvent, useEffect, useMemo, useRef, useState} from 'react';
import {BarcodeMapping, StockItem} from '../types/stock';

interface BarcodeScannerModalProps {
  isOpen: boolean;
  items: StockItem[];
  selectedItem: StockItem | null;
  barcodeMappings: Record<string, BarcodeMapping>;
  onClose: () => void;
  onSelectMatchedProduct: (item: StockItem, mapping: BarcodeMapping) => void;
  onSaveBarcodeMapping: (mapping: BarcodeMapping) => void;
}

async function compressImageDataUrl(fileOrDataUrl: File | string, maxWidth = 360): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxWidth / Math.max(1, img.width));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => reject(new Error('Image load failed'));

    if (typeof fileOrDataUrl === 'string') {
      img.src = fileOrDataUrl;
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        img.src = String(reader.result);
      };
      reader.onerror = () => reject(new Error('File read failed'));
      reader.readAsDataURL(fileOrDataUrl);
    }
  });
}

function captureVideoFrame(containerEl: HTMLElement | null): string {
  if (!containerEl) return '';
  const video = containerEl.querySelector('video');
  if (!video || video.videoWidth === 0 || video.videoHeight === 0) return '';
  const maxWidth = 360;
  const scale = Math.min(1, maxWidth / video.videoWidth);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.72);
}

async function tryDecodeFile(file: File): Promise<string | null> {
  const win = window as unknown as {
    BarcodeDetector?: new (opts?: {formats?: string[]}) => {
      detect: (source: ImageBitmapSource) => Promise<Array<{rawValue?: string}>>;
    };
  };
  if (win.BarcodeDetector) {
    try {
      const bitmap = await createImageBitmap(file);
      const detector = new win.BarcodeDetector();
      const results = await detector.detect(bitmap);
      if (results.length > 0 && results[0].rawValue) {
        return results[0].rawValue.trim();
      }
    } catch {
      // Fallback to Html5Qrcode
    }
  }

  const tempId = 'barcode-file-decoder-tmp';
  let tmpDiv = document.getElementById(tempId);
  if (!tmpDiv) {
    tmpDiv = document.createElement('div');
    tmpDiv.id = tempId;
    tmpDiv.style.display = 'none';
    document.body.appendChild(tmpDiv);
  }
  const scanner = new Html5Qrcode(tempId, {verbose: false});
  try {
    const decoded = await scanner.scanFile(file, false);
    return decoded.trim();
  } catch {
    return null;
  } finally {
    try {
      scanner.clear();
    } catch {
      // ignore
    }
  }
}

export function BarcodeScannerModal({
  isOpen,
  items,
  selectedItem,
  barcodeMappings,
  onClose,
  onSelectMatchedProduct,
  onSaveBarcodeMapping,
}: BarcodeScannerModalProps) {
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [scannedCode, setScannedCode] = useState('');
  const [capturedImage, setCapturedImage] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [linkItemId, setLinkItemId] = useState(selectedItem?.id ?? '');
  const [productSearch, setProductSearch] = useState('');

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const readerContainerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setLinkItemId(selectedItem?.id ?? items[0]?.id ?? '');
      setScannedCode('');
      setCapturedImage('');
      setStatusMsg('');
      setCameraError('');
      setProductSearch('');
    }
  }, [isOpen, selectedItem, items]);

  const stopCamera = async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    setCameraActive(false);
    if (instance) {
      try {
        await instance.stop();
      } catch {
        // ignore if not running
      }
      try {
        instance.clear();
      } catch {
        // ignore
      }
    }
  };

  useEffect(() => {
    if (!isOpen) {
      void stopCamera();
    }
    return () => {
      void stopCamera();
    };
  }, [isOpen]);

  const handleDetectedBarcode = (rawCode: string, snapshotImg: string) => {
    const code = rawCode.trim();
    if (!code) return;

    const existing = barcodeMappings[code];
    if (existing) {
      const matchedItem =
        items.find((it) => it.id === existing.itemId) ||
        items.find((it) => it.sku7 && it.sku7 === existing.sku7) ||
        items.find((it) => it.productName === existing.productName);

      if (matchedItem) {
        void stopCamera();
        onSelectMatchedProduct(matchedItem, existing);
        return;
      }
    }

    setScannedCode(code);
    if (snapshotImg) {
      setCapturedImage(snapshotImg);
    }
    setStatusMsg('NEW BARCODE! PRODUCT SELECT KARKE BARCODE IMG SAVE KAREIN.');
    void stopCamera();
  };

  const startCamera = async () => {
    setCameraError('');
    setStatusMsg('');
    await stopCamera();

    const containerId = 'godown-barcode-reader';
    const el = document.getElementById(containerId);
    if (!el) return;

    try {
      const qr = new Html5Qrcode(containerId, {verbose: false});
      scannerRef.current = qr;
      setCameraActive(true);
      await qr.start(
        {facingMode: 'environment'},
        {
          fps: 10,
          qrbox: {width: 240, height: 140},
          aspectRatio: 1.4,
        },
        (decodedText) => {
          const snap = captureVideoFrame(readerContainerRef.current);
          handleDetectedBarcode(decodedText, snap);
        },
        () => {
          // frame decode ignore
        },
      );
    } catch {
      setCameraActive(false);
      setCameraError('CAMERA START NAHI HUA — PHOTO CAPTURE YA MANUAL CODE USE KAREIN.');
    }
  };

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError('');
    setStatusMsg('BARCODE IMAGE SCAN HO RAHA HE...');

    try {
      const compressed = await compressImageDataUrl(file);
      setCapturedImage(compressed);
      const decoded = await tryDecodeFile(file);
      if (decoded) {
        handleDetectedBarcode(decoded, compressed);
      } else {
        setStatusMsg('BARCODE IMAGE ADD HO GAYA! BARCODE CODE TYPE KARKE SAVE KAREIN.');
      }
    } catch {
      setCameraError('IMAGE LOAD FAIL HUA.');
    }
    e.target.value = '';
  };

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    const list = q
      ? items.filter(
          (it) =>
            it.productName.toLowerCase().includes(q) ||
            String(it.mrp).includes(q),
        )
      : items;
    return list.slice(0, 60);
  }, [items, productSearch]);

  const targetItem = useMemo(
    () => items.find((it) => it.id === linkItemId) ?? selectedItem ?? items[0] ?? null,
    [items, linkItemId, selectedItem],
  );

  const handleSaveLink = () => {
    const cleanCode = scannedCode.trim();
    if (!cleanCode) {
      setCameraError('BARCODE NUMBER ENTER YA SCAN KAREIN.');
      return;
    }
    if (!targetItem) {
      setCameraError('PRODUCT SELECT KAREIN.');
      return;
    }

    const existing = barcodeMappings[cleanCode];
    if (existing && !capturedImage) {
      const matched =
        items.find((it) => it.id === existing.itemId) ||
        items.find((it) => it.sku7 && it.sku7 === existing.sku7);
      if (matched) {
        onSelectMatchedProduct(matched, existing);
        return;
      }
    }

    const mapping: BarcodeMapping = {
      barcode: cleanCode,
      itemId: targetItem.id,
      sku7: targetItem.sku7,
      basepackCode: targetItem.basepackCode,
      productName: targetItem.productName,
      imageDataUrl: capturedImage,
      savedAt: new Date().toISOString(),
    };
    onSaveBarcodeMapping(mapping);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-start justify-center p-[7px]">
      <div className="w-full max-w-lg bg-white text-black border-2 border-black max-h-[60vh] flex flex-col gap-[7px] p-[7px]">
        {/* Header */}
        <div className="flex items-center justify-between gap-[7px] bg-rose-300 text-black min-h-[28px] border border-black">
          <div className="px-1 flex items-center gap-1 text-[11px] font-bold uppercase">
            <Camera className="w-3.5 h-3.5 shrink-0" />
            <span>BARCODE SCANNER &amp; IMG LINK</span>
          </div>
          <button
            type="button"
            onClick={() => {
              void stopCamera();
              onClose();
            }}
            className="min-w-[28px] min-h-[28px] p-0 bg-amber-300 text-black border-l border-black flex items-center justify-center"
            aria-label="Close scanner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-[7px]">
          <button
            type="button"
            onClick={() => {
              if (cameraActive) {
                void stopCamera();
              } else {
                void startCamera();
              }
            }}
            className={`min-h-[30px] p-0 flex items-center justify-center gap-1 text-[11px] font-bold uppercase text-black border border-black ${
              cameraActive ? 'bg-rose-400' : 'bg-sky-300'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{cameraActive ? 'STOP CAMERA' : 'LIVE CAMERA'}</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[30px] p-0 bg-emerald-300 text-black flex items-center justify-center gap-1 text-[11px] font-bold uppercase border border-black"
          >
            <ImagePlus className="w-3.5 h-3.5" />
            <span>ADD BARCODE IMG</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleImageUpload}
            className="hidden"
          />
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto flex-1 flex flex-col gap-[7px] bg-white text-black">
          <div ref={readerContainerRef} className={cameraActive ? 'bg-white border border-black' : 'hidden'}>
            <div id="godown-barcode-reader" className="w-full" />
          </div>

          {statusMsg && (
            <div className="bg-amber-300 text-black p-0 min-h-[24px] flex items-center justify-center text-[11px] font-bold border border-black">
              {statusMsg}
            </div>
          )}

          {cameraError && (
            <div className="bg-rose-300 text-black p-0 min-h-[24px] flex items-center justify-center text-[11px] font-bold border border-black">
              {cameraError}
            </div>
          )}

          {/* Barcode Code + Captured Image Preview */}
          <div className="grid grid-cols-12 gap-[7px] bg-white">
            <div className="col-span-8 flex flex-col border border-black p-0">
              <label className="bg-violet-300 text-black text-[11px] p-0 px-1 uppercase font-bold border-b border-black">
                BARCODE NUMBER (SCAN / TYPE)
              </label>
              <div className="flex gap-[7px] p-0">
                <input
                  type="text"
                  value={scannedCode}
                  onChange={(e) => setScannedCode(e.target.value)}
                  placeholder="ENTER OR SCAN BARCODE..."
                  className="w-full min-h-[28px] p-0 px-1 bg-white text-black text-[11px] font-bold outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    const code = scannedCode.trim();
                    if (code && barcodeMappings[code]) {
                      handleDetectedBarcode(code, capturedImage);
                    } else if (code) {
                      setStatusMsg('NEW BARCODE — PRODUCT SELECT KARKE SAVE KAREIN.');
                    }
                  }}
                  className="min-h-[28px] p-0 px-2 bg-cyan-300 text-black text-[11px] font-bold uppercase border-l border-black shrink-0"
                >
                  FIND
                </button>
              </div>
            </div>
            <div className="col-span-4 flex flex-col items-center justify-center bg-white border border-black min-h-[44px] p-0">
              {capturedImage ? (
                <img
                  src={capturedImage}
                  alt="Barcode"
                  className="w-full h-[44px] object-cover"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full h-full p-0 flex flex-col items-center justify-center text-[11px] bg-amber-100 text-black font-bold"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>IMG ADD</span>
                </button>
              )}
            </div>
          </div>

          {/* Product Picker for 1st Time Link (ONLY PRODUCT NAME + MRP) */}
          <div className="bg-violet-200 text-black p-0 px-1 min-h-[22px] text-[11px] font-bold uppercase flex items-center justify-between border border-black">
            <span className="flex items-center gap-1">
              <Link2 className="w-3 h-3" />
              LINK TO PRODUCT (1ST TIME)
            </span>
          </div>

          <div className="flex items-center bg-white text-black border border-black">
            <Search className="w-3.5 h-3.5 text-black mx-1 shrink-0" />
            <input
              type="text"
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder="PRODUCT NAME / MRP FIND..."
              className="w-full min-h-[26px] p-0 bg-white text-black text-[11px] font-bold outline-none"
            />
          </div>

          <div className="max-h-40 overflow-y-auto flex flex-col gap-[7px]">
            {filteredProducts.map((it) => {
              const active = it.id === targetItem?.id;
              return (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => setLinkItemId(it.id)}
                  className={`w-full text-left p-0 px-1 min-h-[26px] flex items-center justify-between text-[11px] font-bold text-black border border-black shrink-0 ${
                    active ? 'bg-amber-300' : 'bg-white hover:bg-sky-100'
                  }`}
                >
                  <span className="truncate pr-1">{it.productName}</span>
                  <span className="flex items-center gap-1 shrink-0 font-mono-num">
                    <span>MRP:₹{it.mrp.toFixed(2)}</span>
                    {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom Save Link CTA */}
        <button
          type="button"
          onClick={handleSaveLink}
          className="w-full min-h-[32px] p-0 bg-emerald-300 text-black text-[11px] font-bold uppercase flex items-center justify-center gap-1 border border-black"
        >
          <Check className="w-4 h-4" />
          <span>SAVE BARCODE &amp; IMG TO PRODUCT</span>
        </button>
      </div>
    </div>
  );
}
