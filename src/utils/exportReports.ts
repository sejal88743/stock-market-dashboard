import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {LiveStockEntry, ParsedStockReport, StockItem} from '../types/stock';
import {findExistingEntryForItem} from './packingNo';
import {calculateStockValue} from './stockMath';

export interface ReconciledRow {
  item: StockItem;
  boxNo: number | null;
  currentStock: number;
  stockDiff: number;
  stockValue: number;
  isCounted: boolean;
}

export function buildReconciledRows(
  items: StockItem[],
  liveEntries: Record<string, LiveStockEntry>,
): ReconciledRow[] {
  return items.map((item) => {
    const entry = findExistingEntryForItem(item, liveEntries);
    const isCounted = Boolean(entry);
    const boxNo = entry && entry.boxNo >= 1 ? entry.boxNo : null;
    const currentStock = entry ? entry.liveUnits : 0;
    const stockDiff = currentStock - item.units;
    const stockValue = calculateStockValue(currentStock, item.purRate);
    return {
      item,
      boxNo,
      currentStock,
      stockDiff,
      stockValue,
      isCounted,
    };
  });
}

function toCellValue(raw: string, colIdx: number): string | number {
  if (colIdx === 0 || colIdx === 13 || colIdx === 14 || (colIdx >= 16 && colIdx <= 23)) {
    const cleaned = raw.replace(/,/g, '').trim();
    if (cleaned !== '' && cleaned !== 'NA' && !Number.isNaN(Number(cleaned))) {
      return Number(cleaned);
    }
  }
  return raw;
}

export function downloadXlsReport(
  report: ParsedStockReport,
  rows: ReconciledRow[],
  fileName = 'Godown_Stock_Live_Report.xls',
): void {
  const aoa: (string | number)[][] = [];

  const headerLen = Math.max(report.headers.length, 24);
  for (const metaRow of report.metadataRows) {
    const padded = [...metaRow];
    while (padded.length < headerLen + 4) {
      padded.push('');
    }
    aoa.push(padded);
  }

  const baseHeaders = report.headers.slice(0, 24);
  while (baseHeaders.length < 24) {
    baseHeaders.push('');
  }
  aoa.push([...baseHeaders, 'Box No', 'Current Stock', 'Stock Diff', 'Stock Value']);

  let totalReportUnits = 0;
  let totalReportValue = 0;
  let totalTonnage = 0;
  let totalCurrentStock = 0;
  let totalStockDiff = 0;
  let totalCurrentValue = 0;

  for (const r of rows) {
    const cells: (string | number)[] = [];
    for (let i = 0; i < 24; i++) {
      cells.push(toCellValue(r.item.rawCells[i] ?? '', i));
    }
    cells.push(r.boxNo ?? '', r.currentStock, r.stockDiff, r.stockValue);
    aoa.push(cells);

    totalReportUnits += r.item.units;
    totalReportValue += r.item.curStkValue;
    totalTonnage += r.item.tonnage;
    totalCurrentStock += r.currentStock;
    totalStockDiff += r.stockDiff;
    totalCurrentValue += r.stockValue;
  }

  const grandTotal: (string | number)[] = new Array(28).fill('');
  grandTotal[4] = 'Grand Total in Units';
  grandTotal[12] = 0;
  grandTotal[13] = 0;
  grandTotal[14] = totalReportUnits;
  grandTotal[22] = Math.round(totalReportValue * 100) / 100;
  grandTotal[23] = Math.round(totalTonnage * 100) / 100;
  grandTotal[24] = '';
  grandTotal[25] = totalCurrentStock;
  grandTotal[26] = totalStockDiff;
  grandTotal[27] = Math.round(totalCurrentValue * 100) / 100;
  aoa.push(grandTotal);

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [
    {wch: 6},
    {wch: 8},
    {wch: 12},
    {wch: 11},
    {wch: 36},
    {wch: 13},
    {wch: 24},
    {wch: 18},
    {wch: 8},
    {wch: 14},
    {wch: 10},
    {wch: 12},
    {wch: 10},
    {wch: 7},
    {wch: 9},
    {wch: 10},
    {wch: 10},
    {wch: 12},
    {wch: 8},
    {wch: 8},
    {wch: 10},
    {wch: 9},
    {wch: 13},
    {wch: 9},
    {wch: 9},
    {wch: 14},
    {wch: 12},
    {wch: 15},
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Current Stock Report');

  const arrayBuffer = XLSX.write(wb, {bookType: 'xls', type: 'array'}) as ArrayBuffer;
  const blob = new Blob([arrayBuffer], {type: 'application/vnd.ms-excel'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadPdfReport(
  report: ParsedStockReport,
  rows: ReconciledRow[],
  fileName = 'Godown_Stock_Live_Report.pdf',
): void {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a3',
  });

  const metaLines = report.metadataRows
    .map((r) => r.filter((c) => c.trim() !== '').join('  |  '))
    .filter((line) => line.trim() !== '')
    .slice(0, 11);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(0, 0, 0);
  doc.text('CURRENT STOCK REPORT — LIVE GODOWN RECONCILIATION', 10, 12);

  doc.setFontSize(7.5);
  doc.setTextColor(0, 0, 0);
  let y = 17;
  for (const line of metaLines.slice(0, 6)) {
    doc.text(line, 10, y);
    y += 3.8;
  }

  const baseHeaders = report.headers.slice(0, 24);
  while (baseHeaders.length < 24) {
    baseHeaders.push('');
  }
  const head = [[...baseHeaders, 'Box No', 'Current Stock', 'Stock Diff', 'Stock Value']];

  let totalReportUnits = 0;
  let totalReportValue = 0;
  let totalTonnage = 0;
  let totalCurrentStock = 0;
  let totalStockDiff = 0;
  let totalCurrentValue = 0;

  const body = rows.map((r) => {
    totalReportUnits += r.item.units;
    totalReportValue += r.item.curStkValue;
    totalTonnage += r.item.tonnage;
    totalCurrentStock += r.currentStock;
    totalStockDiff += r.stockDiff;
    totalCurrentValue += r.stockValue;

    const cells: string[] = [];
    for (let i = 0; i < 24; i++) {
      cells.push(r.item.rawCells[i] ?? '');
    }
    cells.push(
      r.boxNo ? String(r.boxNo) : '',
      String(r.currentStock),
      r.stockDiff > 0 ? `+${r.stockDiff}` : String(r.stockDiff),
      r.stockValue.toFixed(2),
    );
    return cells;
  });

  const grandTotalRow = new Array<string>(28).fill('');
  grandTotalRow[4] = 'Grand Total in Units';
  grandTotalRow[14] = String(totalReportUnits);
  grandTotalRow[22] = totalReportValue.toFixed(2);
  grandTotalRow[23] = totalTonnage.toFixed(2);
  grandTotalRow[24] = '';
  grandTotalRow[25] = String(totalCurrentStock);
  grandTotalRow[26] = totalStockDiff > 0 ? `+${totalStockDiff}` : String(totalStockDiff);
  grandTotalRow[27] = totalCurrentValue.toFixed(2);

  autoTable(doc, {
    startY: y + 2,
    head,
    body: [...body, grandTotalRow],
    margin: {left: 6, right: 6, top: 8, bottom: 8},
    styles: {
      font: 'helvetica',
      fontStyle: 'bold',
      fontSize: 5.3,
      cellPadding: 1,
      lineColor: [0, 0, 0],
      lineWidth: 0.15,
      textColor: [0, 0, 0],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [253, 224, 71],
      textColor: [0, 0, 0],
      fontStyle: 'bold',
      fontSize: 5.5,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.row.index === body.length) {
        data.cell.styles.fillColor = [254, 243, 199];
        data.cell.styles.textColor = [0, 0, 0];
        data.cell.styles.fontSize = 6;
      } else if (data.section === 'body' && data.column.index >= 24) {
        if (data.column.index === 24) {
          data.cell.styles.fillColor = [254, 240, 138];
        } else if (data.column.index === 25) {
          data.cell.styles.fillColor = [187, 247, 208];
        } else if (data.column.index === 26) {
          data.cell.styles.fillColor = [254, 215, 170];
        } else if (data.column.index === 27) {
          data.cell.styles.fillColor = [191, 219, 254];
        }
      }
    },
  });

  doc.save(fileName);
}
