import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileScan,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useBusinessData } from '../context/BusinessDataContext';
import { formatINR, todayIso } from '../lib/formatters';
import { saveConfirmedInvoice } from '../services/firestoreService';
import {
  CATEGORY_LABELS,
  InvoiceLineItemDraft,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  TransactionCategory,
  TransactionType,
} from '../types';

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
  const [expandedInvoiceId, setExpandedInvoiceId] = useState<string | null>(null);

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

  const startCamera = async () => {
    setError(null);
    setSuccessMsg(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('Live camera capture is not supported in this browser. Please upload an image or PDF file.');
      return;
    }

    stopCamera();
    setCameraStarting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1600 }, height: { ideal: 1200 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => undefined);
        }
      });
    } catch {
      setError('Camera access was denied or unavailable. You can still upload a photo or PDF invoice.');
      stopCamera();
    } finally {
      setCameraStarting(false);
    }
  };

  const captureFromCamera = () => {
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

  const handleExtract = async () => {
    if (!selectedFile) return;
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
        reader.readAsDataURL(selectedFile);
      });

      const token = await getIdToken();
      const resp = await fetch('/api/ai/scan-invoice', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          fileBase64: base64,
          mimeType: selectedFile.type,
          fileName: selectedFile.name,
        }),
      });

      const data = await resp.json();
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
      });
      setDraft(null);
      setIsVerified(false);
      setSelectedFile(null);
      setPreviewUrl(null);
      setSuccessMsg(
        createTx
          ? 'Invoice verified, saved, and linked financial transaction recorded.'
          : 'Invoice verified and archived in your ledger.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save verified invoice.');
    } finally {
      setSaving(false);
    }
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
                {cameraStarting ? (
                  <div className="text-xs text-slate-300 flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Starting camera...
                  </div>
                ) : cameraActive ? (
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="text-center p-6 space-y-2">
                    <Camera className="w-7 h-7 text-slate-400 mx-auto" />
                    <p className="text-xs text-slate-300">Camera preview is paused</p>
                    <button
                      type="button"
                      onClick={startCamera}
                      className="px-3 py-1.5 rounded-lg bg-[#10B981] text-white text-xs font-medium cursor-pointer"
                    >
                      Enable Camera
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!cameraActive}
                  onClick={captureFromCamera}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#10B981] text-white text-xs font-semibold hover:bg-emerald-600 cursor-pointer disabled:opacity-50"
                >
                  <Camera className="w-4 h-4" />
                  Capture Invoice Photo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopCamera();
                    setInputMode('upload');
                  }}
                  className="px-3 py-2.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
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
            <div className="rounded-lg border border-slate-200 overflow-hidden bg-slate-50 max-h-64 flex items-center justify-center">
              <img
                src={previewUrl}
                alt="Scanned invoice preview"
                className="max-h-64 w-auto object-contain"
              />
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

      {/* Confirmed & Verified Invoices Archive */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="font-display text-base font-semibold text-[#101B2B]">
            Verified & Saved Invoices ({invoices.length})
          </h2>
        </div>
        {invoices.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No verified invoices archived yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {invoices.map((inv) => {
              const items = invoiceItems.filter((it) => it.invoiceId === inv.id);
              const expanded = expandedInvoiceId === inv.id;
              return (
                <div key={inv.id} className="p-4 sm:px-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[#101B2B]">
                          {inv.merchantName}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Verified
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Invoice #{inv.invoiceNumber || 'N/A'} · {inv.invoiceDate} · {inv.itemCount} items
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <div className="font-mono-tabular text-sm font-bold text-[#101B2B]">
                          {formatINR(inv.totalAmount)}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono-tabular">
                          Tax: {formatINR(inv.taxAmount)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setExpandedInvoiceId(expanded ? null : inv.id)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        {expanded ? 'Hide Items' : 'View Items'}
                      </button>
                    </div>
                  </div>
                  {expanded && items.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-slate-100 space-y-1.5 text-xs">
                      {items.map((it) => (
                        <div key={it.id} className="flex justify-between text-slate-600">
                          <span>
                            {it.description} ({it.quantity} × {formatINR(it.unitPrice)})
                          </span>
                          <span className="font-mono-tabular font-medium text-[#101B2B]">
                            {formatINR(it.lineTotal)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
