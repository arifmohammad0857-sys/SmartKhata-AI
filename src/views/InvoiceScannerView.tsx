import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Download,
  Eye,
  FileCode2,
  FileScan,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  SwitchCamera,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useBusinessData } from '../context/BusinessDataContext';
import { exportReportPDF, exportToCSV, formatINR, todayIso } from '../lib/formatters';
import { saveConfirmedInvoice } from '../services/firestoreService';
import {
  CATEGORY_LABELS,
  Invoice,
  InvoiceItem,
  InvoiceLineItemDraft,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  TransactionCategory,
  TransactionType,
} from '../types';

function sanitizeFilename(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'invoice'
  );
}

async function compressInvoiceImageForArchive(dataUrl: string): Promise<string | undefined> {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return undefined;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const attempts = [
          { maxDim: 1100, quality: 0.72 },
          { maxDim: 900, quality: 0.6 },
          { maxDim: 720, quality: 0.5 },
        ];
        for (const attempt of attempts) {
          const scale = Math.min(1, attempt.maxDim / Math.max(img.width || 1, img.height || 1));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(undefined);
            return;
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const encoded = canvas.toDataURL('image/jpeg', attempt.quality);
          if (encoded.length <= 260000) {
            resolve(encoded);
            return;
          }
        }
        resolve(undefined);
      } catch {
        resolve(undefined);
      }
    };
    img.onerror = () => resolve(undefined);
    img.src = dataUrl;
  });
}

function triggerDataUrlDownload(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

interface ExtractedDraft {
  merchantName: string;
  invoiceDate: string;
  invoiceNumber: string;
  items: InvoiceLineItemDraft[];
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  suggestedCategory: TransactionCategory;
}

type InputMode = 'upload' | 'camera';

export const InvoiceScannerView: React.FC = () => {
  const { firebaseUser, selectedBusiness, getIdToken } = useAuth();
  const { invoices, invoiceItems } = useBusinessData();

  const [inputMode, setInputMode] = useState<InputMode>('upload');
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [draft, setDraft] = useState<ExtractedDraft | null>(null);
  const [isVerified, setIsVerified] = useState(false);
  const [createTx, setCreateTx] = useState(true);
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [txCategory, setTxCategory] = useState<TransactionCategory>('inventory');
  const [txMethod, setTxMethod] = useState<PaymentMethod>('bank_transfer');
  const [recentSearch, setRecentSearch] = useState('');
  const [activeScanModal, setActiveScanModal] = useState<Invoice | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  useEffect(() => {
    if (cameraActive && !cameraStarting && videoRef.current && streamRef.current) {
      const videoEl = videoRef.current;
      if (videoEl.srcObject !== streamRef.current) {
        videoEl.srcObject = streamRef.current;
      }
      videoEl.play().catch(() => undefined);
    }
  }, [cameraActive, cameraStarting, inputMode]);

  useEffect(() => {
    if (!selectedFile || selectedFile.type !== 'application/pdf') {
      setPdfPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPdfPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [selectedFile]);

  const startCamera = async (requestedFacing: 'environment' | 'user' = facingMode) => {
    setError(null);
    setSuccessMsg(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('Live camera capture is not supported in this browser. Please upload an image or PDF file.');
      return;
    }

    stopCamera();
    setCameraStarting(true);
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: requestedFacing },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
      } catch {
        // Fallback to any available video device if facingMode/resolution constraint fails
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }
      streamRef.current = stream;
      setCameraActive(true);
    } catch (err: any) {
      const name = err?.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setError('Camera permission was denied. Allow camera access in your browser or use Quick Mobile Camera Capture / Upload.');
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setError('No camera device detected on this device. Please upload an invoice image or PDF file.');
      } else {
        setError('Unable to access the camera right now. You can upload an invoice photo or PDF instead.');
      }
      stopCamera();
    } finally {
      setCameraStarting(false);
    }
  };

  const toggleFacingMode = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    startCamera(next);
  };

  const captureFromCamera = (autoExtractAfterCapture = false) => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setError('Camera preview is still initializing. Please try capturing again.');
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setError('Unable to capture image frame.');
      return;
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError('Failed to capture invoice photo.');
          return;
        }
        const capturedFile = new File([blob], `scanned-invoice-${Date.now()}.jpg`, {
          type: 'image/jpeg',
        });
        const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
        setSelectedFile(capturedFile);
        setPreviewUrl(dataUrl);
        setDraft(null);
        setIsVerified(false);
        stopCamera();
        setInputMode('upload');
        if (autoExtractAfterCapture) {
          void extractFile(capturedFile);
        }
      },
      'image/jpeg',
      0.92
    );
  };

  const acceptIncomingFile = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setSuccessMsg(null);

    const allowed = ['image/jpeg', 'image/png', 'application/pdf'];
    if (!allowed.includes(file.type)) {
      setError('Only JPG, PNG, and PDF files are supported.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('File size must be 8 MB or smaller.');
      return;
    }

    stopCamera();
    setSelectedFile(file);
    setDraft(null);
    setIsVerified(false);
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => setPreviewUrl(String(reader.result));
      reader.readAsDataURL(file);
    } else {
      setPreviewUrl(null);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    acceptIncomingFile(e.target.files?.[0]);
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    acceptIncomingFile(e.dataTransfer.files?.[0]);
  };

  const extractFile = async (fileToScan: File) => {
    setScanning(true);
    setError(null);
    setSuccessMsg(null);
    setIsVerified(false);

    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          const idx = result.indexOf(',');
          resolve(idx >= 0 ? result.slice(idx + 1) : result);
        };
        reader.onerror = () => reject(new Error('Failed to read selected file.'));
        reader.readAsDataURL(fileToScan);
      });

      const bodyStr = JSON.stringify({
        fileBase64: base64,
        mimeType: fileToScan.type,
        fileName: fileToScan.name,
      });

      let token = await getIdToken(false);
      let resp = await fetch('/api/ai/scan-invoice', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: bodyStr,
      });

      if (resp.status === 401) {
        token = await getIdToken(true);
        resp = await fetch('/api/ai/scan-invoice', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: bodyStr,
        });
      }

      const rawText = await resp.text();
      let data: any = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = { error: rawText || 'Invoice extraction failed.' };
      }

      if (!resp.ok) {
        throw new Error(data.error || 'Invoice extraction failed.');
      }

      const ext = data.extracted;
      const validCategories = Object.keys(CATEGORY_LABELS);
      const suggestedCat: TransactionCategory = validCategories.includes(ext.suggestedCategory)
        ? (ext.suggestedCategory as TransactionCategory)
        : 'inventory';

      const safeItems: InvoiceLineItemDraft[] = Array.isArray(ext.items)
        ? ext.items.map((it: any) => ({
            description: String(it.description || 'Item'),
            quantity: Number(it.quantity) > 0 ? Number(it.quantity) : 1,
            unitPrice: Math.max(0, Number(it.unitPrice) || 0),
            lineTotal: Math.max(0, Number(it.lineTotal) || 0),
          }))
        : [];

      setDraft({
        merchantName: String(ext.merchantName || 'Unknown Vendor'),
        invoiceDate: /^\d{4}-\d{2}-\d{2}$/.test(String(ext.invoiceDate))
          ? String(ext.invoiceDate)
          : todayIso(),
        invoiceNumber: String(ext.invoiceNumber || ''),
        items: safeItems,
        subtotal: Math.max(0, Number(ext.subtotal) || 0),
        taxAmount: Math.max(0, Number(ext.taxAmount) || 0),
        totalAmount: Math.max(0.01, Number(ext.totalAmount) || 0),
        suggestedCategory: suggestedCat,
      });
      setTxCategory(suggestedCat);
      setTxType(suggestedCat === 'sales' ? 'income' : 'expense');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to scan invoice.');
    } finally {
      setScanning(false);
    }
  };

  const handleExtract = async () => {
    if (!selectedFile) return;
    await extractFile(selectedFile);
  };

  const verificationChecks = useMemo(() => {
    if (!draft) return null;

    const itemsSum = Number(
      draft.items.reduce((sum, it) => sum + Number(it.lineTotal || 0), 0).toFixed(2)
    );
    const expectedTotal = Number((draft.subtotal + draft.taxAmount).toFixed(2));
    const itemsMatchSubtotal =
      draft.items.length === 0 || Math.abs(itemsSum - draft.subtotal) <= 1;
    const totalsReconciled = Math.abs(expectedTotal - draft.totalAmount) <= 1;
    const trimmedInvNum = draft.invoiceNumber.trim().toLowerCase();
    const duplicateMatch =
      trimmedInvNum.length > 0
        ? invoices.find((inv) => inv.invoiceNumber.trim().toLowerCase() === trimmedInvNum) ?? null
        : null;
    const fieldsComplete =
      draft.merchantName.trim().length > 0 &&
      /^\d{4}-\d{2}-\d{2}$/.test(draft.invoiceDate) &&
      draft.totalAmount > 0;

    return {
      itemsSum,
      expectedTotal,
      itemsMatchSubtotal,
      totalsReconciled,
      duplicateMatch,
      fieldsComplete,
      allAutomatedPassed:
        itemsMatchSubtotal && totalsReconciled && !duplicateMatch && fieldsComplete,
    };
  }, [draft, invoices]);

  const handleConfirmSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || !firebaseUser || !selectedBusiness) return;

    if (!draft.merchantName.trim() || draft.totalAmount <= 0) {
      setError('Merchant name and a positive total amount are required.');
      return;
    }
    if (!isVerified) {
      setError('Please verify the extracted invoice fields and check the verification box before saving.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const archivedImageDataUrl = previewUrl
        ? await compressInvoiceImageForArchive(previewUrl)
        : undefined;

      await saveConfirmedInvoice({
        ownerUid: firebaseUser.uid,
        businessId: selectedBusiness.id,
        merchantName: draft.merchantName,
        invoiceNumber: draft.invoiceNumber,
        invoiceDate: draft.invoiceDate,
        subtotal: draft.subtotal,
        taxAmount: draft.taxAmount,
        totalAmount: draft.totalAmount,
        items: draft.items,
        createTransaction: createTx,
        transactionType: txType,
        transactionCategory: txCategory,
        paymentMethod: txMethod,
        scanImageDataUrl: archivedImageDataUrl,
        scanFileName: selectedFile?.name,
        scanMimeType: selectedFile?.type,
      });
      setDraft(null);
      setIsVerified(false);
      setSelectedFile(null);
      setPreviewUrl(null);
      setSuccessMsg(
        createTx
          ? 'Invoice verified, saved to Recent Scans, and linked financial transaction recorded.'
          : 'Invoice verified and archived in Recent Scans.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save verified invoice.');
    } finally {
      setSaving(false);
    }
  };

  const filteredRecentScans = useMemo(() => {
    const q = recentSearch.trim().toLowerCase();
    if (!q) return invoices;
    return invoices.filter(
      (inv) =>
        inv.merchantName.toLowerCase().includes(q) ||
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.invoiceDate.includes(q)
    );
  }, [invoices, recentSearch]);

  const getScanBaseFilename = (inv: Invoice) => {
    const merchantSlug = sanitizeFilename(inv.merchantName);
    const invSlug = sanitizeFilename(inv.invoiceNumber || inv.invoiceDate || inv.id.slice(0, 6));
    return `${merchantSlug}-${invSlug}`;
  };

  const handleDownloadScanImage = (inv: Invoice) => {
    if (!inv.scanImageDataUrl) return;
    triggerDataUrlDownload(inv.scanImageDataUrl, `${getScanBaseFilename(inv)}-scan.jpg`);
  };

  const handleDownloadScanJson = (inv: Invoice, items: InvoiceItem[]) => {
    const payload = {
      id: inv.id,
      merchantName: inv.merchantName,
      invoiceNumber: inv.invoiceNumber,
      invoiceDate: inv.invoiceDate,
      subtotal: inv.subtotal,
      taxAmount: inv.taxAmount,
      totalAmount: inv.totalAmount,
      status: inv.status,
      itemCount: inv.itemCount,
      scanFileName: inv.scanFileName || null,
      scanMimeType: inv.scanMimeType || null,
      items: items.map((it) => ({
        description: it.description,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        lineTotal: it.lineTotal,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    triggerDataUrlDownload(url, `${getScanBaseFilename(inv)}-data.json`);
    URL.revokeObjectURL(url);
  };

  const handleDownloadScanCsv = (inv: Invoice, items: InvoiceItem[]) => {
    const rows: (string | number)[][] =
      items.length > 0
        ? items.map((it) => [
            inv.merchantName,
            inv.invoiceNumber || 'N/A',
            inv.invoiceDate,
            it.description,
            it.quantity,
            it.unitPrice.toFixed(2),
            it.lineTotal.toFixed(2),
            inv.subtotal.toFixed(2),
            inv.taxAmount.toFixed(2),
            inv.totalAmount.toFixed(2),
          ])
        : [
            [
              inv.merchantName,
              inv.invoiceNumber || 'N/A',
              inv.invoiceDate,
              'Invoice Total',
              1,
              inv.subtotal.toFixed(2),
              inv.subtotal.toFixed(2),
              inv.subtotal.toFixed(2),
              inv.taxAmount.toFixed(2),
              inv.totalAmount.toFixed(2),
            ],
          ];

    exportToCSV(
      `${getScanBaseFilename(inv)}-data.csv`,
      [
        'Merchant',
        'Invoice Number',
        'Invoice Date',
        'Item Description',
        'Quantity',
        'Unit Price (INR)',
        'Line Total (INR)',
        'Subtotal (INR)',
        'Tax Amount (INR)',
        'Invoice Total (INR)',
      ],
      rows
    );
  };

  const handleDownloadScanPdf = (inv: Invoice, items: InvoiceItem[]) => {
    const rows: (string | number)[][] =
      items.length > 0
        ? items.map((it, idx) => [
            idx + 1,
            it.description,
            it.quantity,
            formatINR(it.unitPrice),
            formatINR(it.lineTotal),
          ])
        : [[1, 'Consolidated Invoice Amount', 1, formatINR(inv.subtotal), formatINR(inv.subtotal)]];

    exportReportPDF(
      `${getScanBaseFilename(inv)}-extracted.pdf`,
      `Scanned Invoice — ${inv.merchantName}`,
      selectedBusiness?.name || 'SmartKhata Business',
      `Invoice #${inv.invoiceNumber || 'N/A'}  |  Date: ${inv.invoiceDate}`,
      ['#', 'Item Description', 'Qty', 'Unit Price', 'Line Total'],
      rows,
      [
        { label: 'Merchant', value: inv.merchantName },
        { label: 'Invoice Number', value: inv.invoiceNumber || 'N/A' },
        { label: 'Subtotal', value: formatINR(inv.subtotal) },
        { label: 'Tax Amount', value: formatINR(inv.taxAmount) },
        { label: 'Total Amount', value: formatINR(inv.totalAmount) },
      ]
    );
  };

  const handleRevisitInWorkbench = (inv: Invoice, items: InvoiceItem[]) => {
    stopCamera();
    setSelectedFile(null);
    setPreviewUrl(inv.scanImageDataUrl || null);
    setDraft({
      merchantName: inv.merchantName,
      invoiceDate: inv.invoiceDate,
      invoiceNumber: inv.invoiceNumber,
      items: items.map((it) => ({
        description: it.description,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        lineTotal: it.lineTotal,
      })),
      subtotal: inv.subtotal,
      taxAmount: inv.taxAmount,
      totalAmount: inv.totalAmount,
      suggestedCategory: 'inventory',
    });
    setIsVerified(false);
    setActiveScanModal(null);
    setSuccessMsg(`Loaded "${inv.merchantName}" scan into the review workbench.`);
  };

  const updateLineItem = (idx: number, field: keyof InvoiceLineItemDraft, val: string) => {
    if (!draft) return;
    const nextItems = [...draft.items];
    const item = { ...nextItems[idx] };
    if (field === 'description') {
      item.description = val;
    } else {
      const num = Math.max(0, Number(val) || 0);
      item[field] = num;
      if (field === 'quantity' || field === 'unitPrice') {
        item.lineTotal = Number((item.quantity * item.unitPrice).toFixed(2));
      }
    }
    nextItems[idx] = item;
    const newSubtotal = Number(
      nextItems.reduce((sum, it) => sum + it.lineTotal, 0).toFixed(2)
    );
    setDraft({
      ...draft,
      items: nextItems,
      subtotal: newSubtotal,
      totalAmount: Number((newSubtotal + draft.taxAmount).toFixed(2)),
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#101B2B]">
          AI Invoice Scanner & Verification
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Scan with your camera or upload JPG, PNG, or PDF bills to extract line items and verify totals before saving
        </p>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Scan / Upload & Preview Column */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-[#101B2B]">
              1. Scan or Upload Invoice
            </h2>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setInputMode('upload');
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  inputMode === 'upload'
                    ? 'bg-white text-[#101B2B] shadow-xs'
                    : 'text-slate-600 hover:text-[#101B2B]'
                }`}
              >
                Upload
              </button>
              <button
                type="button"
                onClick={() => {
                  setInputMode('camera');
                  startCamera();
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  inputMode === 'camera'
                    ? 'bg-white text-[#101B2B] shadow-xs'
                    : 'text-slate-600 hover:text-[#101B2B]'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                Scan Camera
              </button>
            </div>
          </div>

          {inputMode === 'camera' ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-slate-200 bg-slate-950 overflow-hidden aspect-[4/3] flex items-center justify-center relative">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${
                    cameraActive && !cameraStarting ? 'block' : 'hidden'
                  }`}
                />
                {cameraActive && !cameraStarting && (
                  <div className="pointer-events-none absolute inset-4 border-2 border-dashed border-emerald-400/70 rounded-lg flex items-end justify-center p-2">
                    <span className="px-2 py-0.5 rounded bg-slate-950/75 text-[11px] text-white">
                      Align physical invoice inside frame
                    </span>
                  </div>
                )}
                {cameraStarting && (
                  <div className="text-xs text-slate-300 flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Starting camera...
                  </div>
                )}
                {!cameraStarting && !cameraActive && (
                  <div className="text-center p-6 space-y-2">
                    <Camera className="w-7 h-7 text-slate-400 mx-auto" />
                    <p className="text-xs text-slate-300">Camera preview is paused</p>
                    <button
                      type="button"
                      onClick={() => startCamera()}
                      className="px-3 py-1.5 rounded-lg bg-[#10B981] text-white text-xs font-medium cursor-pointer"
                    >
                      Enable Camera
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!cameraActive || cameraStarting}
                  onClick={() => captureFromCamera(true)}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#10B981] text-white text-xs font-semibold hover:bg-emerald-600 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Camera className="w-4 h-4" />
                  Capture & Scan Invoice
                </button>
                <button
                  type="button"
                  disabled={!cameraActive || cameraStarting}
                  onClick={() => captureFromCamera(false)}
                  className="px-3 py-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-[#101B2B] hover:bg-slate-50 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  Capture Only
                </button>
                <button
                  type="button"
                  disabled={cameraStarting}
                  onClick={toggleFacingMode}
                  title="Switch front/rear camera"
                  aria-label="Switch camera"
                  className="p-2.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <SwitchCamera className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopCamera();
                    setInputMode('upload');
                  }}
                  aria-label="Close camera"
                  className="p-2.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                className={`block border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors ${
                  dragActive
                    ? 'border-[#10B981] bg-emerald-50/40'
                    : 'border-slate-200 hover:border-[#10B981]'
                }`}
              >
                <input
                  type="file"
                  accept="image/jpeg,image/png,application/pdf"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <Upload className="w-7 h-7 text-slate-400 mx-auto mb-2" />
                <div className="text-sm font-medium text-[#101B2B]">
                  {selectedFile ? selectedFile.name : 'Drop or choose JPG, PNG, or PDF invoice'}
                </div>
                <div className="text-xs text-slate-500 mt-1">Maximum file size 8 MB</div>
              </label>

              <label className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer">
                <Camera className="w-3.5 h-3.5 text-[#10B981]" />
                <span>Quick Mobile Camera Capture</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png"
                  capture="environment"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
          )}

          {previewUrl && (
            <div className="space-y-2">
              <div className="rounded-lg border border-slate-200 overflow-hidden bg-slate-50 max-h-64 flex items-center justify-center">
                <img
                  src={previewUrl}
                  alt="Scanned invoice preview"
                  className="max-h-64 w-auto object-contain"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setInputMode('camera');
                    startCamera();
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-[#101B2B] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Retake with Camera
                </button>
              </div>
            </div>
          )}

          {selectedFile && !previewUrl && (
            <div className="space-y-2">
              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 flex items-center gap-3 text-xs text-slate-700">
                <FileText className="w-5 h-5 text-[#101B2B] shrink-0" />
                <span className="truncate">
                  PDF ready for scanning · {(selectedFile.size / 1024).toFixed(1)} KB
                </span>
              </div>
              {pdfPreviewUrl && (
                <iframe
                  title="Uploaded PDF invoice preview"
                  src={pdfPreviewUrl}
                  className="w-full h-52 rounded-lg border border-slate-200 bg-white"
                />
              )}
            </div>
          )}

          <button
            type="button"
            disabled={!selectedFile || scanning}
            onClick={handleExtract}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#101B2B] text-white text-sm font-medium hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
          >
            {scanning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Scanning with Gemini AI...
              </>
            ) : (
              <>
                <FileScan className="w-4 h-4 text-[#10B981]" />
                Scan & Extract Invoice
              </>
            )}
          </button>
        </div>

        {/* Editable Review & Verification Column */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="font-display text-base font-semibold text-[#101B2B]">
            2. Verify & Confirm Extracted Fields
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">
            Run math reconciliation, check for duplicate bills, and verify fields before committing to your books
          </p>

          {!draft ? (
            <div className="h-64 border border-dashed border-slate-200 rounded-xl flex flex-col items-center justify-center text-center p-6">
              <FileScan className="w-8 h-8 text-slate-300 mb-2" />
              <p className="text-sm font-medium text-slate-700">
                No scanned invoice to verify yet
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm">
                Capture a bill with your camera or upload an invoice file, then click Scan & Extract Invoice to verify structured fields here.
              </p>
            </div>
          ) : (
            <form onSubmit={handleConfirmSave} className="space-y-4">
              {/* Automated Verification Audit Panel */}
              {verificationChecks && (
                <div
                  className={`rounded-xl border p-4 space-y-2.5 ${
                    verificationChecks.allAutomatedPassed
                      ? 'bg-emerald-50/60 border-emerald-200'
                      : 'bg-amber-50/70 border-amber-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#101B2B]">
                      {verificationChecks.allAutomatedPassed ? (
                        <>
                          <ShieldCheck className="w-4 h-4 text-[#10B981]" />
                          Automated Verification Passed
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="w-4 h-4 text-amber-600" />
                          Verification Checks Need Review
                        </>
                      )}
                    </div>
                    {(!verificationChecks.itemsMatchSubtotal || !verificationChecks.totalsReconciled) && (
                      <button
                        type="button"
                        onClick={() => {
                          const syncedSubtotal =
                            draft.items.length > 0 ? verificationChecks.itemsSum : draft.subtotal;
                          const syncedTotal = Number((syncedSubtotal + draft.taxAmount).toFixed(2));
                          setDraft({
                            ...draft,
                            subtotal: syncedSubtotal,
                            totalAmount: syncedTotal,
                          });
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-slate-200 text-[11px] font-medium text-[#101B2B] hover:bg-slate-50 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3 text-[#10B981]" />
                        Auto-Reconcile Totals
                      </button>
                    )}
                  </div>

                  <div className="grid sm:grid-cols-3 gap-2 text-[11px]">
                    <div className="flex items-center gap-1.5 text-slate-700">
                      {verificationChecks.itemsMatchSubtotal ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      )}
                      <span>
                        {verificationChecks.itemsMatchSubtotal
                          ? 'Line items match subtotal'
                          : `Items sum (${formatINR(verificationChecks.itemsSum)}) ≠ subtotal`}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-slate-700">
                      {verificationChecks.totalsReconciled ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      )}
                      <span>
                        {verificationChecks.totalsReconciled
                          ? 'Subtotal + Tax = Total'
                          : `Subtotal + Tax = ${formatINR(verificationChecks.expectedTotal)}`}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-slate-700">
                      {!verificationChecks.duplicateMatch ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      )}
                      <span>
                        {!verificationChecks.duplicateMatch
                          ? 'No duplicate invoice #'
                          : `Duplicate bill #${verificationChecks.duplicateMatch.invoiceNumber}`}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="grid sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Merchant Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={draft.merchantName}
                    onChange={(e) => setDraft({ ...draft, merchantName: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Invoice Number
                  </label>
                  <input
                    type="text"
                    value={draft.invoiceNumber}
                    onChange={(e) => setDraft({ ...draft, invoiceNumber: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 font-mono-tabular focus:outline-none focus:border-[#10B981]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Invoice Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={draft.invoiceDate}
                    onChange={(e) => setDraft({ ...draft, invoiceDate: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
                  />
                </div>
              </div>

              {/* Line Items */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-slate-700">
                    Line Items ({draft.items.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        items: [
                          ...draft.items,
                          { description: 'New item', quantity: 1, unitPrice: 0, lineTotal: 0 },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs text-[#10B981] font-medium hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Line Item
                  </button>
                </div>

                <div className="border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 px-3">Description</th>
                        <th className="py-2 px-2 w-20">Qty</th>
                        <th className="py-2 px-2 w-24">Unit (₹)</th>
                        <th className="py-2 px-2 w-24 text-right">Total (₹)</th>
                        <th className="py-2 px-2 w-10" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {draft.items.map((item, idx) => (
                        <tr key={idx}>
                          <td className="p-2">
                            <input
                              type="text"
                              value={item.description}
                              onChange={(e) => updateLineItem(idx, 'description', e.target.value)}
                              className="w-full px-2 py-1 border border-slate-200 rounded text-xs"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              step="0.01"
                              min="0.01"
                              value={item.quantity}
                              onChange={(e) => updateLineItem(idx, 'quantity', e.target.value)}
                              className="w-full px-2 py-1 border border-slate-200 rounded text-xs font-mono-tabular"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={item.unitPrice}
                              onChange={(e) => updateLineItem(idx, 'unitPrice', e.target.value)}
                              className="w-full px-2 py-1 border border-slate-200 rounded text-xs font-mono-tabular"
                            />
                          </td>
                          <td className="p-2 text-right font-mono-tabular font-medium">
                            {formatINR(item.lineTotal)}
                          </td>
                          <td className="p-2 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                const next = draft.items.filter((_, i) => i !== idx);
                                const sub = Number(
                                  next.reduce((s, it) => s + it.lineTotal, 0).toFixed(2)
                                );
                                setDraft({
                                  ...draft,
                                  items: next,
                                  subtotal: sub,
                                  totalAmount: Number((sub + draft.taxAmount).toFixed(2)),
                                });
                              }}
                              className="text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Subtotal (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={draft.subtotal}
                    onChange={(e) => setDraft({ ...draft, subtotal: Number(e.target.value) || 0 })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tax / GST (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={draft.taxAmount}
                    onChange={(e) => setDraft({ ...draft, taxAmount: Number(e.target.value) || 0 })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Total Amount (₹) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={draft.totalAmount}
                    onChange={(e) => setDraft({ ...draft, totalAmount: Number(e.target.value) || 0 })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 font-mono-tabular font-semibold"
                  />
                </div>
              </div>

              {/* Linked Transaction Options */}
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                <label className="flex items-center gap-2 text-xs font-medium text-[#101B2B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createTx}
                    onChange={(e) => setCreateTx(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Also record a financial transaction in my ledger
                </label>

                {createTx && (
                  <div className="grid sm:grid-cols-3 gap-3">
                    <select
                      value={txType}
                      onChange={(e) => setTxType(e.target.value as TransactionType)}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                    >
                      <option value="expense">Expense</option>
                      <option value="income">Income</option>
                    </select>
                    <select
                      value={txCategory}
                      onChange={(e) => setTxCategory(e.target.value as TransactionCategory)}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                    >
                      {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={txMethod}
                      onChange={(e) => setTxMethod(e.target.value as PaymentMethod)}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                    >
                      {Object.entries(PAYMENT_METHOD_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Explicit Human Verification Confirmation */}
              <div className="p-3.5 rounded-lg border border-slate-200 bg-white">
                <label className="flex items-start gap-2.5 text-xs text-[#101B2B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isVerified}
                    onChange={(e) => setIsVerified(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-[#10B981] focus:ring-[#10B981]"
                  />
                  <span>
                    <span className="font-semibold">Verify Invoice Accuracy:</span> I have reviewed the extracted merchant, date, line items, GST, and total amount against the original document.
                  </span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setDraft(null);
                    setIsVerified(false);
                  }}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Discard
                </button>
                <button
                  type="submit"
                  disabled={saving || !isVerified}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#10B981] text-white text-xs font-semibold hover:bg-emerald-600 cursor-pointer disabled:opacity-50"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {saving ? 'Saving...' : 'Verify & Save Invoice'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Recent Scans Gallery */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#101B2B]">
              Recent Scans ({invoices.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Revisit archived invoice captures, inspect line items, and download images or extracted data
            </p>
          </div>
          {invoices.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={recentSearch}
                onChange={(e) => setRecentSearch(e.target.value)}
                placeholder="Search merchant or invoice #..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs text-[#101B2B] focus:outline-none focus:ring-2 focus:ring-[#10B981]/30 focus:border-[#10B981]"
              />
            </div>
          )}
        </div>

        {invoices.length === 0 ? (
          <div className="p-10 text-center">
            <ImageIcon className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <div className="text-sm font-medium text-[#101B2B]">No recent scans yet</div>
            <p className="text-xs text-slate-500 mt-1">
              Scan a bill with your camera or upload an invoice above to build your visual archive.
            </p>
          </div>
        ) : filteredRecentScans.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No scanned invoices match &ldquo;{recentSearch}&rdquo;.
          </div>
        ) : (
          <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredRecentScans.map((inv) => {
              const items = invoiceItems.filter((it) => it.invoiceId === inv.id);
              const isPdf = inv.scanMimeType === 'application/pdf';

              return (
                <div
                  key={inv.id}
                  className="group border border-slate-200 rounded-xl overflow-hidden bg-slate-50/40 flex flex-col justify-between transition-colors hover:border-slate-300"
                >
                  {/* Visual Thumbnail */}
                  <button
                    type="button"
                    onClick={() => setActiveScanModal(inv)}
                    className="relative h-40 w-full bg-slate-100 border-b border-slate-200 overflow-hidden text-left cursor-pointer"
                  >
                    {inv.scanImageDataUrl ? (
                      <img
                        src={inv.scanImageDataUrl}
                        alt={`Invoice from ${inv.merchantName}`}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : isPdf ? (
                      <div className="w-full h-full flex flex-col items-center justify-center p-4 text-slate-500">
                        <FileText className="w-8 h-8 text-slate-400 mb-1.5" />
                        <span className="text-xs font-medium text-[#101B2B]">PDF Invoice</span>
                        {inv.scanFileName && (
                          <span className="text-[11px] text-slate-500 truncate max-w-full mt-0.5">
                            {inv.scanFileName}
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-4 text-slate-400">
                        <FileScan className="w-8 h-8 mb-1.5" />
                        <span className="text-xs font-medium text-slate-600">Extracted Record</span>
                        <span className="text-[11px] text-slate-400 mt-0.5">No image archived</span>
                      </div>
                    )}

                    <div className="absolute inset-x-0 bottom-0 px-3 py-2 bg-gradient-to-t from-slate-950/75 via-slate-950/35 to-transparent flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-white">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
                        Verified
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-white/90">
                        <Eye className="w-3 h-3" />
                        Revisit
                      </span>
                    </div>
                  </button>

                  {/* Metadata & Actions */}
                  <div className="p-4 bg-white flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[#101B2B] truncate">
                          {inv.merchantName}
                        </h3>
                        <span className="font-mono-tabular text-sm font-bold text-[#101B2B] shrink-0">
                          {formatINR(inv.totalAmount)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1">
                        <span className="truncate">
                          #{inv.invoiceNumber || 'N/A'} · {inv.invoiceDate}
                        </span>
                        <span className="font-mono-tabular shrink-0">
                          {inv.itemCount} {inv.itemCount === 1 ? 'item' : 'items'}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={() => setActiveScanModal(inv)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#101B2B] text-white text-[11px] font-medium hover:bg-slate-800 cursor-pointer"
                      >
                        <Eye className="w-3 h-3" />
                        Revisit
                      </button>

                      <div className="flex items-center gap-1">
                        {inv.scanImageDataUrl && (
                          <button
                            type="button"
                            onClick={() => handleDownloadScanImage(inv)}
                            title="Download scanned invoice image"
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <Download className="w-3 h-3 text-[#10B981]" />
                            Image
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDownloadScanJson(inv, items)}
                          title="Download extracted invoice data as JSON"
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <FileCode2 className="w-3 h-3 text-slate-500" />
                          JSON
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadScanCsv(inv, items)}
                          title="Download extracted invoice items as CSV"
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3 h-3 text-slate-500" />
                          CSV
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Revisit Scan Detail Modal */}
      {activeScanModal && (() => {
        const modalItems = invoiceItems.filter((it) => it.invoiceId === activeScanModal.id);
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
            onClick={() => setActiveScanModal(null)}
          >
            <div
              className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-base font-bold text-[#101B2B] truncate">
                      {activeScanModal.merchantName}
                    </h3>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 shrink-0">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Verified Scan
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Invoice #{activeScanModal.invoiceNumber || 'N/A'} · {activeScanModal.invoiceDate}
                    {activeScanModal.scanFileName ? ` · ${activeScanModal.scanFileName}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveScanModal(null)}
                  aria-label="Close scan details"
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-5 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Scanned Image Column */}
                <div className="lg:col-span-5 space-y-3">
                  <div className="border border-slate-200 rounded-xl bg-slate-50 overflow-hidden flex items-center justify-center min-h-[260px]">
                    {activeScanModal.scanImageDataUrl ? (
                      <img
                        src={activeScanModal.scanImageDataUrl}
                        alt={`Scanned invoice from ${activeScanModal.merchantName}`}
                        className="w-full max-h-[420px] object-contain"
                      />
                    ) : (
                      <div className="p-6 text-center text-slate-500">
                        <FileText className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                        <div className="text-xs font-medium text-[#101B2B]">
                          {activeScanModal.scanMimeType === 'application/pdf'
                            ? 'PDF Invoice Record'
                            : 'No Image Archived'}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1">
                          All extracted fields and itemized totals remain stored and downloadable.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {activeScanModal.scanImageDataUrl && (
                      <button
                        type="button"
                        onClick={() => handleDownloadScanImage(activeScanModal)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#10B981] text-white text-xs font-semibold hover:bg-emerald-600 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download Image
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRevisitInWorkbench(activeScanModal, modalItems)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-[#101B2B] hover:bg-slate-50 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Load in Workbench
                    </button>
                  </div>
                </div>

                {/* Extracted Data Column */}
                <div className="lg:col-span-7 space-y-4">
                  <div className="grid grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div>
                      <div className="text-[11px] text-slate-500">Subtotal</div>
                      <div className="font-mono-tabular text-sm font-semibold text-[#101B2B] mt-0.5">
                        {formatINR(activeScanModal.subtotal)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">Tax</div>
                      <div className="font-mono-tabular text-sm font-semibold text-[#101B2B] mt-0.5">
                        {formatINR(activeScanModal.taxAmount)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">Total Amount</div>
                      <div className="font-mono-tabular text-sm font-bold text-[#10B981] mt-0.5">
                        {formatINR(activeScanModal.totalAmount)}
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-[#101B2B]">
                        Extracted Line Items ({modalItems.length})
                      </span>
                    </div>
                    {modalItems.length === 0 ? (
                      <div className="p-4 rounded-xl border border-slate-200 text-xs text-slate-500 text-center">
                        No individual line items recorded for this invoice.
                      </div>
                    ) : (
                      <div className="border border-slate-200 rounded-xl overflow-hidden">
                        <table className="w-full text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                            <tr>
                              <th className="text-left font-medium px-3 py-2">Description</th>
                              <th className="text-right font-medium px-3 py-2">Qty</th>
                              <th className="text-right font-medium px-3 py-2">Rate</th>
                              <th className="text-right font-medium px-3 py-2">Total</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {modalItems.map((it) => (
                              <tr key={it.id}>
                                <td className="px-3 py-2 text-[#101B2B] font-medium">
                                  {it.description}
                                </td>
                                <td className="px-3 py-2 text-right font-mono-tabular text-slate-600">
                                  {it.quantity}
                                </td>
                                <td className="px-3 py-2 text-right font-mono-tabular text-slate-600">
                                  {formatINR(it.unitPrice)}
                                </td>
                                <td className="px-3 py-2 text-right font-mono-tabular font-semibold text-[#101B2B]">
                                  {formatINR(it.lineTotal)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-100">
                    <div className="text-[11px] font-medium text-slate-500 mb-2">
                      Download Extracted Data
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleDownloadScanJson(activeScanModal, modalItems)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-[#101B2B] hover:bg-slate-50 cursor-pointer"
                      >
                        <FileCode2 className="w-3.5 h-3.5 text-[#10B981]" />
                        JSON Data
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadScanCsv(activeScanModal, modalItems)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-[#101B2B] hover:bg-slate-50 cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-[#10B981]" />
                        CSV Spreadsheet
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadScanPdf(activeScanModal, modalItems)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-[#101B2B] hover:bg-slate-50 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#10B981]" />
                        PDF Summary
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
