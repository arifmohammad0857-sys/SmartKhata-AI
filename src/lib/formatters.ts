import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

export function formatINR(amount: number, showDecimals = true): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(safe);
}

export function formatCompactINR(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 10000000) {
    return `${sign}₹${(abs / 10000000).toFixed(2)}Cr`;
  }
  if (abs >= 100000) {
    return `${sign}₹${(abs / 100000).toFixed(2)}L`;
  }
  if (abs >= 1000) {
    return `${sign}₹${(abs / 1000).toFixed(1)}K`;
  }
  return `${sign}₹${abs.toFixed(0)}`;
}

export function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysAgoIso(days: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function startOfMonthIso(monthsBack = 0): string {
  const dt = new Date();
  dt.setMonth(dt.getMonth() - monthsBack, 1);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01`;
}

export function endOfPrevMonthIso(): string {
  const dt = new Date();
  dt.setDate(0);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function sanitizePdfText(value: string | number): string {
  return String(value ?? '')
    .replace(/₹/g, 'Rs. ')
    .replace(/²/g, '2')
    .replace(/–|—/g, '-');
}

function formatPdfINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `Rs. ${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe)}`;
}

export function exportToCSV(
  filename: string,
  headers: string[],
  rows: (string | number)[][]
): void {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ].join('\n');

  const blob = new Blob(['\uFEFF' + csvContent], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportToExcel(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: (string | number)[][]
): void {
  const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(
    workbook,
    filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`
  );
}

export function exportReportPDF(
  filename: string,
  title: string,
  businessName: string,
  subtitle: string,
  headers: string[],
  rows: (string | number)[][],
  summaryPairs?: Array<{ label: string; value: string }>,
  totalsRow?: (string | number)[]
): void {
  const orientation = headers.length >= 6 ? 'landscape' : 'portrait';
  const doc = new jsPDF({ orientation, unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  doc.setFillColor(16, 27, 43);
  doc.rect(0, 0, pageWidth, 78, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text('SMARTKHATA AI', 40, 31);

  doc.setFontSize(11);
  doc.setTextColor(16, 185, 129);
  doc.text(sanitizePdfText(title), 40, 50);

  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text(
    sanitizePdfText(`${businessName}  |  Generated ${todayIso()}`),
    40,
    65
  );

  let yPos = 104;
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(10);
  const subtitleLines = doc.splitTextToSize(
    sanitizePdfText(subtitle),
    pageWidth - 80
  );
  doc.text(subtitleLines, 40, yPos);
  yPos += subtitleLines.length * 14 + 6;

  if (summaryPairs && summaryPairs.length > 0) {
    summaryPairs.forEach((pair) => {
      doc.setFontSize(9.5);
      doc.setTextColor(71, 85, 105);
      doc.text(`${sanitizePdfText(pair.label)}:`, 40, yPos);
      doc.setTextColor(16, 27, 43);
      doc.text(sanitizePdfText(pair.value), 220, yPos);
      yPos += 16;
    });
    yPos += 8;
  }

  const formatCell = (cell: string | number, colIdx: number): string => {
    if (typeof cell === 'number') {
      if (headers[colIdx]?.includes('(INR)')) {
        return formatPdfINR(cell);
      }
      return String(cell);
    }
    return sanitizePdfText(cell);
  };

  const columnStyles: Record<number, { halign?: 'left' | 'right' | 'center' }> = {};
  headers.forEach((h, idx) => {
    const sampleNumeric = rows.some((r) => typeof r[idx] === 'number');
    if (sampleNumeric || h.includes('(INR)')) {
      columnStyles[idx] = { halign: 'right' };
    }
  });

  autoTable(doc, {
    startY: yPos,
    head: [headers.map((h) => sanitizePdfText(h))],
    body: rows.map((r) => r.map((c, idx) => formatCell(c, idx))),
    foot: totalsRow
      ? [totalsRow.map((c, idx) => formatCell(c, idx))]
      : undefined,
    showFoot: totalsRow ? 'lastPage' : undefined,
    styles: {
      fontSize: 8.5,
      cellPadding: 6,
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [16, 27, 43],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [16, 27, 43],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles,
    margin: { left: 40, right: 40, bottom: 42 },
  });

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      sanitizePdfText(`${businessName} - SmartKhata AI Financial Statement`),
      40,
      pageHeight - 20
    );
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - 40, pageHeight - 20, {
      align: 'right',
    });
  }

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}
