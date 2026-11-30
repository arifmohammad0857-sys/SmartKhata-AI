import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Loader2,
  RotateCcw,
  Send,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useBusinessData } from '../context/BusinessDataContext';
import { endOfPrevMonthIso, startOfMonthIso } from '../lib/formatters';
import { CATEGORY_LABELS } from '../types';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

const SUGGESTED_PROMPTS = [
  'What is my total revenue and net profit?',
  'What are my monthly expenses by category?',
  'How much money is pending from Khata customers?',
  'Compare this month and last month revenue.',
  'Which inventory items are low on stock or highest value?',
  'Explain my latest sales forecast.',
  'Suggest practical ways to reduce my expenses.',
];

function renderInlineFormatting(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#101B2B]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 rounded bg-slate-200/70 font-mono-tabular text-[12px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedAssistantText({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-sm leading-relaxed">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={i} className="h-1" />;
        }
        if (/^#{1,4}\s+/.test(trimmed)) {
          const heading = trimmed.replace(/^#{1,4}\s+/, '');
          return (
            <div key={i} className="font-display font-semibold text-[#101B2B] pt-1">
              {renderInlineFormatting(heading)}
            </div>
          );
        }
        if (/^[-*•]\s+/.test(trimmed)) {
          const item = trimmed.replace(/^[-*•]\s+/, '');
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span className="text-[#10B981] font-bold mt-0.5">•</span>
              <span className="flex-1">{renderInlineFormatting(item)}</span>
            </div>
          );
        }
        if (/^\d+\.\s+/.test(trimmed)) {
          const match = trimmed.match(/^(\d+\.)\s+(.*)$/);
          if (match) {
            return (
              <div key={i} className="flex items-start gap-2 pl-1">
                <span className="font-mono-tabular font-semibold text-slate-600 shrink-0">
                  {match[1]}
                </span>
                <span className="flex-1">{renderInlineFormatting(match[2])}</span>
              </div>
            );
          }
        }
        return <p key={i}>{renderInlineFormatting(trimmed)}</p>;
      })}
    </div>
  );
}

interface AiChatPanelProps {
  compact?: boolean;
}

export const AiChatPanel: React.FC<AiChatPanelProps> = ({ compact = false }) => {
  const { selectedBusiness, getIdToken } = useAuth();
  const { transactions, customers, products, invoices, salesPredictions } = useBusinessData();

  const makeGreeting = (bizName?: string): ChatMessage => ({
    role: 'assistant',
    text: `Namaste! I am SmartKhata AI for **${bizName || 'your business'}**. Ask me anything about your live revenue, expenses, monthly budget, customer Khata dues, inventory valuation, or sales forecast.`,
  });

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    makeGreeting(selectedBusiness?.name),
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    abortRef.current?.abort();
    setMessages([makeGreeting(selectedBusiness?.name)]);
    setError(null);
    setLoading(false);
  }, [selectedBusiness?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const businessContext = useMemo(() => {
    const thisMonthStart = startOfMonthIso(0);
    const prevMonthStart = startOfMonthIso(1);
    const prevMonthEnd = endOfPrevMonthIso();

    let totalRevenue = 0;
    let totalExpenses = 0;
    let thisMonthRev = 0;
    let thisMonthExp = 0;
    let prevMonthRev = 0;
    let prevMonthExp = 0;
    const expenseByCategory: Record<string, number> = {};
    const incomeByCategory: Record<string, number> = {};

    transactions.forEach((t) => {
      const cat = CATEGORY_LABELS[t.category] || t.category;
      if (t.type === 'income') {
        totalRevenue += t.amount;
        incomeByCategory[cat] = (incomeByCategory[cat] || 0) + t.amount;
        if (t.date >= thisMonthStart) thisMonthRev += t.amount;
        else if (t.date >= prevMonthStart && t.date <= prevMonthEnd) prevMonthRev += t.amount;
      } else {
        totalExpenses += t.amount;
        expenseByCategory[cat] = (expenseByCategory[cat] || 0) + t.amount;
        if (t.date >= thisMonthStart) thisMonthExp += t.amount;
        else if (t.date >= prevMonthStart && t.date <= prevMonthEnd) prevMonthExp += t.amount;
      }
    });

    const totalPendingKhata = customers.reduce(
      (s, c) => s + Math.max(0, c.outstandingBalance),
      0
    );

    const inventoryCostValue = products.reduce(
      (s, p) => s + p.purchasePrice * p.stockQuantity,
      0
    );
    const inventoryRetailValue = products.reduce(
      (s, p) => s + p.sellingPrice * p.stockQuantity,
      0
    );
    const lowStockItems = products
      .filter((p) => p.stockQuantity <= p.lowStockThreshold)
      .map((p) => ({
        name: p.name,
        sku: p.sku,
        stock: p.stockQuantity,
        threshold: p.lowStockThreshold,
      }));

    const latestForecast = salesPredictions[0] ?? null;
    const budgetLimit = selectedBusiness?.monthlyBudgetLimit ?? null;

    return {
      businessName: selectedBusiness?.name,
      category: selectedBusiness?.category,
      currency: 'INR',
      totals: {
        totalRevenue,
        totalExpenses,
        netProfit: totalRevenue - totalExpenses,
        transactionCount: transactions.length,
        invoiceCount: invoices.length,
      },
      monthComparison: {
        thisMonthRevenue: thisMonthRev,
        thisMonthExpenses: thisMonthExp,
        lastMonthRevenue: prevMonthRev,
        lastMonthExpenses: prevMonthExp,
      },
      monthlyBudget: {
        limitInr: budgetLimit,
        warningThresholdPct: selectedBusiness?.budgetAlertPct ?? 80,
        thisMonthExpenses: thisMonthExp,
        remainingOrOver:
          typeof budgetLimit === 'number' && budgetLimit > 0
            ? budgetLimit - thisMonthExp
            : null,
        exceeded:
          typeof budgetLimit === 'number' && budgetLimit > 0 && thisMonthExp > budgetLimit,
      },
      expenseByCategory,
      incomeByCategory,
      khata: {
        totalCustomers: customers.length,
        totalPendingReceivables: totalPendingKhata,
        topPendingCustomers: customers
          .filter((c) => c.outstandingBalance > 0)
          .slice(0, 10)
          .map((c) => ({ name: c.name, outstandingBalance: c.outstandingBalance })),
      },
      inventory: {
        totalSKUs: products.length,
        inventoryCostValue,
        inventoryRetailValue,
        lowStockItems,
        topProductsByStockValue: [...products]
          .sort(
            (a, b) =>
              b.sellingPrice * b.stockQuantity - a.sellingPrice * a.stockQuantity
          )
          .slice(0, 10)
          .map((p) => ({
            name: p.name,
            sku: p.sku,
            stock: p.stockQuantity,
            sellingPrice: p.sellingPrice,
          })),
      },
      latestSalesForecast: latestForecast
        ? {
            horizonDays: latestForecast.horizonDays,
            modelName: latestForecast.modelName,
            r2Score: latestForecast.r2Score,
            mae: latestForecast.mae,
            predictedTotal: latestForecast.predictedTotal,
          }
        : null,
      recentTransactions: transactions.slice(0, 20).map((t) => ({
        date: t.date,
        type: t.type,
        category: t.category,
        amount: t.amount,
        description: t.description,
      })),
    };
  }, [selectedBusiness, transactions, customers, products, invoices, salesPredictions]);

  const callAssistantWithRetry = async (
    endpoint: string,
    payload: Record<string, unknown>,
    signal: AbortSignal
  ): Promise<Response> => {
    let token = await getIdToken(false);
    let resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
      signal,
    });

    if (resp.status === 401) {
      token = await getIdToken(true);
      resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
        signal,
      });
    }
    return resp;
  };

  const sendQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;

    setError(null);
    const nextMessages: ChatMessage[] = [...messages, { role: 'user', text: trimmed }];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const requestPayload = {
      question: trimmed,
      history: nextMessages.slice(-8),
      businessContext,
    };

    try {
      const resp = await callAssistantWithRetry(
        '/api/ai/assistant/stream',
        requestPayload,
        controller.signal
      );

      if (!resp.ok) {
        const rawErr = await resp.text();
        let errMessage = 'Failed to reach SmartKhata AI Assistant.';
        try {
          const parsed = JSON.parse(rawErr);
          if (parsed?.error) errMessage = parsed.error;
        } catch {
          if (rawErr) errMessage = rawErr;
        }
        throw new Error(errMessage);
      }

      const contentType = resp.headers.get('content-type') || '';
      if (!resp.body || !contentType.includes('text/event-stream')) {
        const json = await resp.json();
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', text: json.answer || 'No response received.' },
        ]);
        return;
      }

      // Stream SSE chunks incrementally into the new assistant message
      setMessages((prev) => [...prev, { role: 'assistant', text: '' }]);
      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulated = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';

        for (const evt of events) {
          const dataLine = evt
            .split('\n')
            .find((l) => l.startsWith('data: '));
          if (!dataLine) continue;

          const payloadStr = dataLine.slice(6).trim();
          if (!payloadStr) continue;
          const parsed = JSON.parse(payloadStr);

          if (parsed.error) {
            throw new Error(parsed.error);
          }
          if (parsed.text) {
            accumulated += parsed.text;
            setMessages((prev) => {
              const updated = [...prev];
              const lastIdx = updated.length - 1;
              if (lastIdx >= 0 && updated[lastIdx].role === 'assistant') {
                updated[lastIdx] = { role: 'assistant', text: accumulated };
              }
              return updated;
            });
          }
        }
      }

      if (!accumulated.trim()) {
        setMessages((prev) => {
          const updated = [...prev];
          const lastIdx = updated.length - 1;
          if (lastIdx >= 0 && updated[lastIdx].role === 'assistant' && !updated[lastIdx].text) {
            updated[lastIdx] = {
              role: 'assistant',
              text: 'Unable to generate an answer from your current business records.',
            };
          }
          return updated;
        });
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      // Remove empty assistant placeholder if stream failed before any text arrived
      setMessages((prev) => {
        if (prev.length > 0 && prev[prev.length - 1].role === 'assistant' && !prev[prev.length - 1].text) {
          return prev.slice(0, -1);
        }
        return prev;
      });
      setError(err instanceof Error ? err.message : 'Unable to reach AI Assistant.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (idx: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx((curr) => (curr === idx ? null : curr)), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className={compact ? 'flex flex-col h-full min-h-0' : 'space-y-4'}>
      {/* Connected Records Strip + Reset */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span className="font-mono-tabular">
          Grounded in {transactions.length} transactions · {customers.length} Khata accounts · {products.length} SKUs
        </span>
        <button
          type="button"
          onClick={() => {
            abortRef.current?.abort();
            setMessages([makeGreeting(selectedBusiness?.name)]);
            setError(null);
            setLoading(false);
          }}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-medium cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          New Chat
        </button>
      </div>

      {/* Quick Prompts */}
      <div className={compact ? 'flex flex-wrap gap-1.5 my-3' : 'flex flex-wrap gap-2'}>
        {(compact ? SUGGESTED_PROMPTS.slice(0, 4) : SUGGESTED_PROMPTS).map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => sendQuestion(q)}
            className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:border-[#10B981] hover:text-[#101B2B] transition-colors cursor-pointer disabled:opacity-50 text-left"
          >
            {q}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 mb-3">
          {error}
        </div>
      )}

      {/* Chat Container */}
      <div
        className={`bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden ${
          compact ? 'flex-1 min-h-0' : 'h-[540px]'
        }`}
      >
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex items-start gap-3 ${
                m.role === 'user' ? 'justify-end' : 'justify-start'
              }`}
            >
              {m.role === 'assistant' && (
                <div className="w-8 h-8 rounded-lg bg-[#101B2B] text-[#10B981] flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
              )}
              <div
                className={`group relative max-w-[85%] rounded-xl px-4 py-3 ${
                  m.role === 'user'
                    ? 'bg-[#101B2B] text-white text-sm leading-relaxed whitespace-pre-wrap'
                    : 'bg-slate-50 border border-slate-200 text-[#101B2B]'
                }`}
              >
                {m.role === 'assistant' ? (
                  m.text ? (
                    <>
                      <FormattedAssistantText text={m.text} />
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => handleCopy(idx, m.text)}
                          aria-label="Copy response"
                          className="mt-2 inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          {copiedIdx === idx ? (
                            <>
                              <Check className="w-3 h-3 text-[#10B981]" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              Copy
                            </>
                          )}
                        </button>
                      )}
                    </>
                  ) : (
                    <span className="inline-flex items-center gap-2 text-xs text-slate-500">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#10B981]" />
                      Analyzing your live business records...
                    </span>
                  )
                ) : (
                  m.text
                )}
              </div>
              {m.role === 'user' && (
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                  <User className="w-4 h-4" />
                </div>
              )}
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion(input);
          }}
          className="p-3.5 sm:p-4 border-t border-slate-200 flex items-center gap-2.5 bg-slate-50/70"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={1000}
            placeholder="Ask about revenue, expenses, budget, Khata dues, or forecast..."
            className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#10B981]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#10B981] text-white text-sm font-medium hover:bg-emerald-600 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span className="hidden sm:inline">{loading ? 'Thinking...' : 'Ask AI'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
