# SmartKhata AI

**Smart Business. Smarter Money. Better Decisions.**

SmartKhata AI is a full-stack business accounting, Digital Khata, inventory management, AI invoice OCR, and sales forecasting platform built for Indian small businesses, retailers, kirana stores, wholesalers, and entrepreneurs.

---

## Key Features

- **Multi-Business Workspaces & Authentication**
  - Firebase Authentication (Email/Password with verification, Google Sign-In, Password Reset).
  - Manage multiple isolated business workspaces plus an optional isolated **Demo Workspace** populated with sample Indian retail data.
- **Financial Dashboard & Monthly Budget Alerts**
  - Live KPI metrics (Total Revenue, Total Expenses, Net Profit & margin, Pending Customer Credit, Month-over-Month growth) computed directly from persisted Firestore records.
  - Date filters (`Today`, `Last 7 Days`, `This Month`, `All Time`, and `Custom` range).
  - Cashflow area chart and category-wise expense breakdown donut chart.
  - Configurable monthly expense budget limit with early-warning percentage threshold and automated dashboard + notification alerts.
- **Multi-Language Support (i18n)**
  - Instant UI language switching across **English**, **Hindi (हिन्दी)**, **Marathi (मराठी)**, **Telugu (తెలుగు)**, and **Tamil (தமிழ்)** from the top navigation bar or Settings, persisted locally with Indic script font support.
- **Transaction Ledger & Recurring Scheduling**
  - Add, edit, delete, search, and filter income/expense records by category (`sales`, `rent`, `salaries`, `inventory`, `electricity`, `transportation`, `other_income`, `other_expense`), payment method (`Cash`, `UPI`, `Bank Transfer`, `Card`, `Credit`), and date.
  - Schedule recurring income and expenses (`Weekly`, `Monthly`, `Quarterly`, `Yearly`) with quick presets, pause/resume controls, manual trigger, and idempotent auto-logging.
- **AI Invoice Scanner (Upload + Live Camera)**
  - Upload `JPG`, `PNG`, or `PDF` bills—or capture directly via device camera—and extract merchant name, invoice number, invoice date, line items, subtotal, tax, and total amount via server-side Gemini multimodal processing.
  - Editable confirmation screen before saving to invoices and transactions, plus a **Recent Scans** gallery with side-by-side preview and `PNG/JPG`, `JSON`, `CSV`, and `PDF` exports.
- **Digital Khata & Instant UPI QR Collect**
  - Track customer credit (`Give Credit`), record repayments (`Record Repayment` with optional automatic ledger income entry), inspect running statements, and copy WhatsApp-ready payment reminders.
  - Generate NPCI-compliant `upi://pay` QR codes pre-filled with the customer's due amount and merchant VPA, download branded PNG QR payment cards, and settle paid entries in one click.
- **Inventory Management**
  - SKU catalog with purchase price, selling price, stock quantity, unit tracking, low-stock threshold alerts, stock valuation, and movement history (`in`, `out`, `adjustment`).
- **ML Sales Forecasting**
  - Python (`ml/predict_sales.py`) Scikit-learn forecasting pipeline executed by the Express backend over actual daily revenue history, returning predicted revenue, confidence intervals, and model metrics (`R²`, `MAE`)—or clear guidance when historical data is insufficient.
- **Gemini AI Business Assistant**
  - Interactive streaming AI assistant accessible as a dedicated view and global quick-access drawer, grounded strictly in the authenticated user's active business data.
- **Reports & Exports**
  - Profit & Loss, Monthly Revenue, Expense Breakdown, Customer Credit, Inventory Valuation, and Sales Prediction reports with period filtering, search, and **PDF**, **CSV**, and **Excel (`.xlsx`)** exports.
- **Subscription Plans & Immutable Audit Trail**
  - Tier comparison & simulated plan management (`Free`, `Starter`, `Professional`, `Business`) plus append-only financial audit logging in Settings.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, Recharts
- **Backend:** Express (`server.ts`) with Vite dev middleware, Firebase Admin token verification (`Bearer` ID token), `@google/genai` SDK
- **Database & Auth:** Firebase Authentication + Cloud Firestore (`firebase-blueprint.json`, `firestore.rules`)
- **ML Forecasting:** Python 3 (`ml/predict_sales.py`)
- **Exports & QR:** `jspdf`, `jspdf-autotable`, `xlsx`, `qrcode`

---

## Project Structure

```text
├── ml/
│   └── predict_sales.py        # Python sales forecasting model
├── src/
│   ├── components/             # AppShell, AuthView, AiChatPanel, BusinessOnboarding, Logo
│   ├── context/                # AuthContext, BusinessDataContext, I18nContext
│   ├── i18n/                   # English, Hindi, Marathi, Telugu, Tamil dictionaries
│   ├── lib/                    # Firebase init, formatters, CSV/Excel/PDF export helpers
│   ├── services/               # Backend API client, Firestore CRUD, demo workspace seeder
│   ├── types/                  # TypeScript models & labels
│   └── views/                  # Dashboard, Transactions, InvoiceScanner, DigitalKhata,
│                               # Inventory, SalesPrediction, AiAssistant, Reports,
│                               # Subscription, Settings
├── firebase-blueprint.json     # Firestore data schema definition
├── firestore.rules             # Firestore Security Rules
├── server.ts                   # Express server + API routes + Vite SSR/static serving
├── package.json
└── .env.example
```

---

## Environment Variables

Configure secrets via `.env` (or AI Studio **Settings > Secrets**). See `.env.example`:

| Variable | Description |
| :--- | :--- |
| `GEMINI_API_KEY` | Server-side Google Gemini API key used by `/api/ai/scan-invoice`, `/api/ai/assistant`, and `/api/ai/assistant/stream`. Never exposed to client code. |
| `APP_URL` | Base URL where the application is hosted. |

Firebase client configuration is stored in `firebase-applet-config.json`.

---

## Getting Started

1. **Install Node dependencies:**
   ```bash
   npm install
   ```

2. **Start the development server (runs Express + Vite on port 3000):**
   ```bash
   npm run dev
   ```

3. **Type-check & build for production:**
   ```bash
   npm run lint
   npm run build
   ```

4. **Run the production server:**
   ```bash
   npm start
   ```

---

## API Endpoints

All `/api/ai/*` and `/api/ml/*` routes require an authenticated Firebase `Authorization: Bearer <idToken>` header verified via `firebase-admin/auth`:

- `GET /api/health` — Returns server status and whether `GEMINI_API_KEY` is configured.
- `POST /api/ai/scan-invoice` — Extracts structured invoice line items and totals from `JPG`, `PNG`, or `PDF` uploads (max 8 MB).
- `POST /api/ai/assistant` — Answers financial questions using the user's business records.
- `POST /api/ai/assistant/stream` — Server-Sent Events (SSE) streaming assistant response.
- `POST /api/ml/predict-sales` — Spawns `python3 ml/predict_sales.py` to generate 7–30 day sales forecasts.

---

## Security Notes

- Business isolation is enforced at the database layer via `firestore.rules` (`ownerUid == request.auth.uid`) and strictly validated document schemas.
- `GEMINI_API_KEY` is accessed exclusively inside `server.ts` and never bundled into client assets.
- Financial mutations (transactions, Khata entries, stock adjustments, workspace updates, recurring logs) record append-only entries in the `auditLogs` subcollection.
