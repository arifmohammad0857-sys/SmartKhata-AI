import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth, DecodedIdToken } from 'firebase-admin/auth';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize Firebase Admin strictly for verifying client ID tokens (requires no IAM role)
const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
};

function parseGeminiErrorMessage(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error?.message) {
      return String(parsed.error.message);
    }
  } catch {
    // Not JSON; return trimmed raw message
  }
  return raw;
}

interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
    return;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) {
    res.status(401).json({ error: 'Authentication required. Empty token.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    req.user = decoded;
    next();
  } catch (err) {
    console.error('Token verification failed:', err);
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
  }
};

const ALLOWED_INVOICE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'application/pdf',
]);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '12mb' }));

  // Health endpoint (no sensitive info exposed)
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', geminiConfigured: Boolean(getGeminiClient()) });
  });

  // 1. AI Invoice Scanner (Gemini Multimodal OCR & Structured Extraction)
  app.post('/api/ai/scan-invoice', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'Gemini AI service is not configured. Please configure GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const { fileBase64, mimeType, fileName } = req.body ?? {};
      if (typeof fileBase64 !== 'string' || !fileBase64.trim()) {
        res.status(400).json({ error: 'Missing invoice file data.' });
        return;
      }
      if (typeof mimeType !== 'string' || !ALLOWED_INVOICE_MIMES.has(mimeType)) {
        res.status(400).json({ error: 'Unsupported file type. Only JPG, PNG, and PDF files are allowed.' });
        return;
      }

      const approxBytes = Math.ceil((fileBase64.length * 3) / 4);
      if (approxBytes > 8 * 1024 * 1024) {
        res.status(400).json({ error: 'File exceeds the 8 MB upload limit.' });
        return;
      }

      const todayIso = new Date().toISOString().slice(0, 10);

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: fileBase64,
              },
            },
            {
              text:
                `Extract structured accounting data from this Indian business invoice or receipt (${typeof fileName === 'string' ? fileName.slice(0, 80) : 'invoice'}). ` +
                `Return accurate numeric quantities, unit prices, tax amount, and total amount in INR. ` +
                `Format invoiceDate strictly as YYYY-MM-DD (if unclear, use ${todayIso}). ` +
                `Choose suggestedCategory from: inventory, rent, electricity, transportation, salaries, other_expense, sales.`,
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              merchantName: { type: Type.STRING, description: 'Vendor or store name on the invoice.' },
              invoiceDate: { type: Type.STRING, description: 'Invoice date in YYYY-MM-DD format.' },
              invoiceNumber: { type: Type.STRING, description: 'Invoice or bill number.' },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    description: { type: Type.STRING },
                    quantity: { type: Type.NUMBER },
                    unitPrice: { type: Type.NUMBER },
                    lineTotal: { type: Type.NUMBER },
                  },
                  required: ['description', 'quantity', 'unitPrice', 'lineTotal'],
                },
              },
              subtotal: { type: Type.NUMBER },
              taxAmount: { type: Type.NUMBER },
              totalAmount: { type: Type.NUMBER },
              suggestedCategory: { type: Type.STRING },
            },
            required: [
              'merchantName',
              'invoiceDate',
              'invoiceNumber',
              'items',
              'subtotal',
              'taxAmount',
              'totalAmount',
              'suggestedCategory',
            ],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json({ extracted: parsed });
    } catch (err: any) {
      console.error('Invoice scan error:', err);
      const status = typeof err?.status === 'number' ? err.status : 500;
      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: err?.message || 'Failed to extract invoice details with Gemini AI.',
      });
    }
  });

  function buildAssistantPromptPayload(body: unknown) {
    const { question, history, businessContext } = (body ?? {}) as {
      question?: unknown;
      history?: unknown;
      businessContext?: unknown;
    };
    if (typeof question !== 'string' || question.trim().length === 0 || question.length > 1000) {
      return { error: 'Please enter a valid question (up to 1000 characters).' as const };
    }

    const safeContextStr = JSON.stringify(businessContext ?? {}).slice(0, 24000);
    const safeHistory = Array.isArray(history)
      ? history
          .slice(-8)
          .filter(
            (m: any) =>
              m &&
              (m.role === 'user' || m.role === 'assistant') &&
              typeof m.text === 'string' &&
              m.text.length <= 2500
          )
          .map((m: any) => `${m.role === 'user' ? 'Owner' : 'SmartKhata AI'}: ${m.text}`)
          .join('\n')
      : '';

    const systemInstruction = [
      'You are SmartKhata AI, a rigorous, transparent financial intelligence advisor for Indian small businesses and retailers.',
      'You MUST answer strictly using the authenticated user business context JSON provided below.',
      'Format all monetary amounts in Indian Rupees (INR / ₹) using Indian numbering formatting where helpful.',
      'NEVER fabricate or guess financial figures, sales numbers, customer balances, or inventory counts that are not present in the context.',
      'If the requested information is missing or empty in the business context, clearly state that no matching records exist yet and suggest what to record.',
      'Show brief, clear arithmetic steps when explaining net profit, margins, month-over-month comparisons, budget variance, or forecasts.',
      'Keep answers well-structured with concise headings or bullet points.',
    ].join(' ');

    const prompt = [
      'AUTHENTICATED BUSINESS RECORDS (JSON):',
      safeContextStr,
      '',
      safeHistory ? `RECENT CONVERSATION:\n${safeHistory}\n` : '',
      `OWNER QUESTION: ${question.trim()}`,
    ].join('\n');

    return { systemInstruction, prompt };
  }

  // 2. Gemini AI Business Assistant (JSON endpoint)
  app.post('/api/ai/assistant', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'Gemini AI assistant is not configured. Please configure GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const built = buildAssistantPromptPayload(req.body);
      if ('error' in built) {
        res.status(400).json({ error: built.error });
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: built.prompt,
        config: {
          systemInstruction: built.systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      res.json({
        answer: response.text ?? 'Unable to generate an answer from your business records.',
      });
    } catch (err: any) {
      console.error('AI assistant error:', err);
      const status = typeof err?.status === 'number' ? err.status : 500;
      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: parseGeminiErrorMessage(err, 'Failed to reach SmartKhata AI Assistant.'),
      });
    }
  });

  // 2b. Gemini AI Business Assistant (SSE Streaming endpoint)
  app.post('/api/ai/assistant/stream', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'Gemini AI assistant is not configured. Please configure GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const built = buildAssistantPromptPayload(req.body);
      if ('error' in built) {
        res.status(400).json({ error: built.error });
        return;
      }

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const stream = await ai.models.generateContentStream({
        model: 'gemini-4-hydrogen',
        contents: built.prompt,
        config: {
          systemInstruction: built.systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      for await (const chunk of stream) {
        const text = chunk.text;
        if (text) {
          res.write(`data: ${JSON.stringify({ text })}\n\n`);
        }
      }
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (err: any) {
      console.error('AI assistant stream error:', err);
      const msg = parseGeminiErrorMessage(err, 'Failed to reach SmartKhata AI Assistant.');
      if (!res.headersSent) {
        const status = typeof err?.status === 'number' ? err.status : 500;
        res.status(status >= 400 && status < 600 ? status : 500).json({ error: msg });
      } else {
        res.write(`data: ${JSON.stringify({ error: msg })}\n\n`);
        res.end();
      }
    }
  });

  // 3. Python ML Sales Prediction Endpoint
  app.post('/api/ml/predict-sales', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const { dailySales, horizonDays } = req.body ?? {};
      if (!Array.isArray(dailySales)) {
        res.status(400).json({ error: 'dailySales must be an array of { date, amount } records.' });
        return;
      }

      const sanitizedSales = dailySales.slice(0, 3650).map((d: any) => ({
        date: typeof d?.date === 'string' ? d.date.slice(0, 10) : '',
        amount: typeof d?.amount === 'number' && Number.isFinite(d.amount) ? d.amount : 0,
      }));

      const parsedHorizon =
        typeof horizonDays === 'number' && Number.isFinite(horizonDays)
          ? Math.max(7, Math.min(30, Math.round(horizonDays)))
          : 14;

      const scriptPath = path.resolve(__dirname, 'ml', 'predict_sales.py');
      const result = await new Promise<string>((resolve, reject) => {
        const py = spawn('python3', [scriptPath], { shell: false });
        let stdout = '';
        let stderr = '';

        const timer = setTimeout(() => {
          py.kill('SIGKILL');
          reject(new Error('Sales prediction timed out.'));
        }, 10000);

        py.stdout.on('data', (chunk) => {
          stdout += chunk.toString();
        });
        py.stderr.on('data', (chunk) => {
          stderr += chunk.toString();
        });
        py.on('error', (err) => {
          clearTimeout(timer);
          reject(err);
        });
        py.on('close', (code) => {
          clearTimeout(timer);
          if (code !== 0) {
            reject(new Error(stderr || `Python ML process exited with code ${code}`));
            return;
          }
          resolve(stdout);
        });

        py.stdin.write(JSON.stringify({ dailySales: sanitizedSales, horizonDays: parsedHorizon }));
        py.stdin.end();
      });

      const parsed = JSON.parse(result);
      res.json(parsed);
    } catch (err: any) {
      console.error('ML prediction error:', err);
      res.status(500).json({
        error: err?.message || 'Failed to execute Python sales forecasting module.',
      });
    }
  });

  // Vite middleware in dev, static serving in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SmartKhata AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
