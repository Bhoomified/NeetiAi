"use client";
import { api, confirmTouch } from "@/lib/api";

import { useState, useEffect, useRef } from "react";
import Spending from "@/components/Spending";
import Nav from "@/components/Nav";
import PageBackground from "@/components/PageBackground";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useAuth } from "@/lib/auth-context";
import StackedHeading from "@/components/StackedHeading";

type Transaction = {
  id: number;
  merchant_raw: string;
  amount: number;
  category: string | null;
  confidence_score: number | null;
  date: string;
};

type Explanation = {
  category: string | null;
  confidence: number | null;
  method: string;
  contributors: { feature: string; contribution: number; is_amount: boolean }[];
  note?: string;
};

type ForecastCategory = { category: string; predicted_amount: number; method: string };
type Forecast = {
  weeks_of_history: number;
  predicted_total: number;
  total_method: string;
  categories: ForecastCategory[];
};

type IncomeSource = { id: number; label: string; amount: number; frequency: string };

const LOW_CONFIDENCE = 0.6;

function ConfidenceBadge({ score }: { score: number | null }) {
  if (score === null) return null;
  const low = score < LOW_CONFIDENCE;
  return (
    <span
      className={`text-[11px] font-semibold px-2.5 py-1 rounded-full ${
        low ? "bg-rust/10 text-rust border border-rust/25" : "bg-forest/10 text-forest border border-forest/25"
      }`}
    >
      {low ? "Review" : "Suggested"}
    </span>
  );
}

export default function Dashboard() {
  const { backendUser } = useAuth();
  const USER_ID = backendUser?.id;

  const [merchant, setMerchant] = useState("");
  const [amount, setAmount] = useState("");
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [loading, setLoading] = useState(false);

  // Income source state (moved from budget page)
  const [incomeSources, setIncomeSources] = useState<IncomeSource[]>([]);
  const [totalWeeklyIncome, setTotalWeeklyIncome] = useState<number | null>(null);
  const [newLabel, setNewLabel] = useState("");
  const [newAmount, setNewAmount] = useState("");
  const [newFrequency, setNewFrequency] = useState<"weekly" | "monthly" | "one_time">("weekly");
  const [explainingId, setExplainingId] = useState<number | null>(null);
  const [explanation, setExplanation] = useState<Explanation | null>(null);
  const [problem, setProblem] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [summary, setSummary] = useState("");
  async function importExpenses() {
    if (!file || importing) return;
    setImporting(true);
    try {
      if (file.size > 50000) return setSummary("Choose a CSV under 50 KB.");
      const res = await api("/import/expenses", {
        method: "POST", headers: {"Content-Type":"application/json"},
        body: JSON.stringify({csv_text: await file.text()}),
      });
      const data = await res.json();
      if (!res.ok) return setSummary(data.detail);
      setSummary(`Added ${data.added} expenses. Skipped ${data.skipped} matching rows.`);
      confirmTouch();
      await loadAll();
    } catch {
      setSummary("Could not read the CSV. Check your file and retry.");
    } finally {
      setImporting(false);
    }
  }
  const [limit, setLimit] = useState(10);
  const sentinel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!sentinel.current || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(([item]) => {
      if (item.isIntersecting) setLimit(n => n + 10);
    }, {rootMargin:"120px"});
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [transactions.length, limit, loaded]);

  async function correct(id: number, category: string) {
    setProblem("");
    const res = await api(`/transactions/${id}`, {
      method: "PATCH", headers: {"Content-Type":"application/json"}, body: JSON.stringify({category}),
    });
    if (!res.ok) return setProblem((await res.json()).detail);
    confirmTouch();
    setExplainingId(null);
    await loadAll();
  }
  async function loadAll() {
    try {
      const [txRes, fcRes] = await Promise.all([
        api(`/transactions/${USER_ID}`),
        api(`/forecast/${USER_ID}`),
      ]);

      if (!txRes.ok) {
        console.error("Transactions fetch failed:", txRes.status, await txRes.text());
        setProblem("Could not load transactions. Refresh to retry.");
        setLoaded(false);
      } else {
        const txData = await txRes.json();
        setLoaded(true);
        setTransactions(Array.isArray(txData) ? txData : []);
      }

      if (!fcRes.ok) {
        console.error("Forecast fetch failed:", fcRes.status, await fcRes.text());
        setForecast(null);
      } else {
        setForecast(await fcRes.json());
      }
    } catch (err) {
      console.error("Could not reach backend — is uvicorn running on :8000?", err);
      setProblem("Could not load transactions. Refresh to retry.");
        setLoaded(false);
      setForecast(null);
    }
  }
  async function loadIncome() {
    const res = await api(`/income-sources/${USER_ID}`);
    const data = await res.json();
    if (!res.ok) return setProblem(data.detail);
    setIncomeSources(data.sources);
    setTotalWeeklyIncome(data.weekly_income);
  }

  async function addIncomeSource() {
    if (!newLabel || !newAmount) return;
    setProblem("");
    const res = await api("/income-sources", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: USER_ID, label: newLabel, amount: parseFloat(newAmount), frequency: newFrequency }),
    });
    if (!res.ok) { setLoading(false); return setProblem((await res.json()).detail); }
    confirmTouch();
    setNewLabel("");
    setNewAmount("");
    await loadIncome();
  }

  async function removeIncomeSource(id: number) {
    setProblem("");
    const res = await api(`/income-sources/${id}`, { method: "DELETE" });
    if (!res.ok) { setLoading(false); return setProblem((await res.json()).detail); }
    confirmTouch();
    await loadIncome();
  }

  useEffect(() => {
    if (!USER_ID) return; // wait until the real backend user ID exists
    loadAll();
    loadIncome();

  }, [USER_ID]);

  async function addTransaction() {
    if (!merchant || !amount) return;
    setLoading(true);
    setProblem("");
    const res = await api("/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: USER_ID, merchant_raw: merchant, amount: parseFloat(amount) }),
    });
    if (!res.ok) { setLoading(false); return setProblem((await res.json()).detail); }
    confirmTouch();
    setMerchant("");
    setAmount("");
    await loadAll();
    setLoading(false);
  }

    async function explainTransaction(txId: number) {
    if (explainingId === txId) {
      setExplainingId(null);
      setExplanation(null);
      return;
    }
    setExplainingId(txId);
    setExplanation(null);
    try {
      const res = await api(`/transactions/${txId}/explain`);
      if (res.ok) setExplanation(await res.json());
      else { setExplainingId(null); setProblem("Details unavailable."); }
    } catch {
      setExplanation(null);
    }
  }
  
  return (
    <ProtectedRoute>
      <main className="relative min-h-screen bg-paper pb-24 overflow-x-hidden">
        <PageBackground />
        <Nav />

        <div className="max-w-5xl mx-auto px-6 sm:px-8 pt-12 space-y-8">
          <div>
            <div className="text-center sm:text-left">
      <StackedHeading
          serif={`Hey ${backendUser?.name?.split(" ")[0] || "there"}`}
          mono="Here's where your money went"
          align="left"
              />
          </div>
          </div>

          {problem && <p role="alert" className="rounded-2xl bg-white p-4 text-rust">{problem}</p>}
          {loaded ? <Spending entries={transactions} /> : !problem && <p role="status">Loading spending…</p>}
          <details className="glass rounded-2xl p-5">
            <summary className="cursor-pointer font-semibold">Import past spending from CSV</summary>
            <div className="space-y-3 mt-4 text-sm">
              <p>Upload only expenses, up to 100 rows. Remove account numbers and personal details. Use dates in India and amounts in rupees.</p>
              <pre className="p-3 rounded-xl bg-white/70">date,merchant_raw,amount<br/>2025-04-14,Uber,240.00</pre>
              <p>Identical imported date, merchant and amount combinations count once. Enter repeated purchases individually.</p>
              <input aria-label="Expenses CSV" type="file" accept=".csv" className="max-w-full" onChange={e => {
                setFile(e.target.files?.[0] ?? null); setSummary("");
              }} />
              <button className="bg-forest text-white rounded-full px-5 py-3 disabled:opacity-50" disabled={!file || importing} onClick={importExpenses}>
                {importing ? "Importing…" : "Import expenses"}
              </button>
              <p role="status">{summary}</p>
            </div>
          </details>
          {/* Income sources (moved from budget page) */}
          <div className="glass rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl text-forest">Your income</h2>
              {totalWeeklyIncome !== null && (
                <span className="tabular text-sm ink-strong">₹{totalWeeklyIncome.toLocaleString()}/wk total</span>
                )}
            </div>

            <p className="text-sm">One-time income counts only until Sunday night in India.</p>
            {incomeSources.length > 0 && (
              <div className="space-y-2">
                {incomeSources.map((s) => (
                  <div key={s.id} className="flex items-center justify-between text-sm p-3 rounded-xl bg-elevated/50">
                    <span>{s.label}</span>
                    <div className="flex items-center gap-3">
                        <span className="tabular text-ink-soft">
                          ₹{s.amount} {s.frequency === "one_time" ? "· one-time" : `/ ${s.frequency}`}
                        </span>
                        <button onClick={() => removeIncomeSource(s.id)} className="text-rust text-xs hover:underline">
                        remove
                        </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                className="flex-1 bg-elevated border border-hairline rounded-xl px-3 py-2.5 text-sm
                           placeholder:text-ink-soft/60 focus:outline-none focus:ring-2 focus:ring-gold/50"
                placeholder="e.g. Weekend tutoring"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
              />
              <input
                className="sm:w-28 bg-elevated border border-hairline rounded-xl px-3 py-2.5 text-sm tabular
                           placeholder:text-ink-soft/60 focus:outline-none focus:ring-2 focus:ring-gold/50"
                placeholder="Amount"
                value={newAmount}
                onChange={(e) => setNewAmount(e.target.value)}
              />
              <select
                value={newFrequency}
                onChange={(e) => setNewFrequency(e.target.value as "weekly" | "monthly" | "one_time")}
                className="bg-elevated border border-hairline rounded-xl px-3 py-2.5 text-sm"
              >
                <option value="weekly">per week</option>
                <option value="monthly">per month</option>
                <option value="one_time">one-time</option>
              </select>
              <button
                onClick={addIncomeSource}
                className="px-5 py-2.5 bg-forest text-white rounded-xl text-sm font-medium
                           hover:bg-ink transition-colors duration-200 ease-out"
              >
                Add
              </button>
            </div>
          </div>

          {/* Add transaction */}
          <div id="record" className="glass rounded-3xl p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                className="flex-1 bg-elevated/80 border border-hairline rounded-2xl px-4 py-3.5 text-sm
                           placeholder:text-ink-soft/60 focus:outline-none focus:ring-2 focus:ring-gold/50
                           transition-all duration-200 ease-out"
                placeholder="Merchant — e.g. SWIGGY ORDER 123"
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
              />
              <input
                className="sm:w-32 bg-elevated/80 border border-hairline rounded-2xl px-4 py-3.5 text-sm tabular
                           placeholder:text-ink-soft/60 focus:outline-none focus:ring-2 focus:ring-gold/50
                           transition-all duration-200 ease-out"
                placeholder="Amount"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
              <button
                onClick={addTransaction}
                disabled={loading}
                className="px-6 py-3.5 bg-forest text-white rounded-2xl font-medium
                           hover:bg-ink transition-colors duration-200 ease-out disabled:opacity-50"
              >
                {loading ? "Adding…" : "Add"}
              </button>
            </div>
          </div>

          <div className="grid lg:grid-cols-5 gap-6">
            {/* Transaction list */}
            <div className="lg:col-span-3 space-y-3">
              <h2 className="font-display text-2xl text-forest mb-4">Recent transactions</h2>
              {loaded && transactions.length === 0 && (
                <div className="glass rounded-2xl p-8 text-center text-ink-soft text-sm">
                  No transactions yet — add one above.
                </div>
              )}
              {transactions.slice(0, limit).map((tx) => (
          <div key={tx.id} className="space-y-2">
            <button
              onClick={() => explainTransaction(tx.id)}
              className="w-full group flex items-center justify-between gap-4 p-4 rounded-2xl border border-hairline
                        bg-elevated/50 hover:border-gold hover:-translate-y-0.5
                        transition-all duration-200 ease-out text-left"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium truncate">{tx.merchant_raw}</p>
                <p className="text-xs text-ink-soft capitalize mt-0.5">
                  {tx.category ?? "uncategorized"}
                  <span className="text-forest underline ml-2 transition-opacity duration-200">
                    details
                  </span>
                </p>
              </div>
              <ConfidenceBadge score={tx.confidence_score} />
              <span className="tabular text-sm ink-strong whitespace-nowrap">₹{tx.amount}</span>
            </button>

            <label className="flex items-center gap-2 justify-end text-sm">
              Category
              <select className="rounded-xl border p-2 capitalize" aria-label={"Category for " + tx.merchant_raw}
                value={tx.category || "uncategorized"} onChange={e => correct(tx.id, e.target.value)}>
                {["food","transport","shopping","entertainment","rent","recharge","education","misc","uncategorized"].map(cat =>
                  <option key={cat} value={cat}>{cat}</option>)}
              </select>
            </label>
            {explainingId === tx.id && (
              <div className="glass-solid rounded-2xl p-4 text-sm space-y-3">
                {!explanation ? (
                  <p className="text-ink-soft text-xs">Working out why…</p>
                ) : (
                  <>
                    <p>{explanation.method === "manual" ? "You selected this category." :
                      "Suggested from the merchant description and amount. Change the category above if it looks wrong."}</p>
                  </>
                )}
              </div>
            )}
            </div>
          ))}
            {transactions.length > limit && <button ref={sentinel} className="glass rounded-full px-5 py-3" onClick={() => setLimit(limit + 10)}>Show more transactions</button>}
            </div>

            {/* Forecast panel */}
            <div className="lg:col-span-2 space-y-4">
              <h2 className="font-display text-2xl text-forest mb-4">This week's forecast</h2>
              <div className="glass-forest rounded-3xl p-6 text-base">
                <p className="text-xs uppercase tracking-wide text-gold mb-2">Predicted total</p>
                <p className="font-display text-4xl mb-1">
                  {forecast?.weeks_of_history ? "₹" + forecast.predicted_total.toLocaleString("en-IN") : "—"}
                </p>
                <p className="text-xs text-base/60">
                  {!forecast?.weeks_of_history ? "Import past expenses or finish your first week to see an estimate." : forecast.total_method === "random_forest" ? "Model-based prediction" : "Based on recent average"}
                </p>
              </div>
              {forecast && forecast.categories.length > 0 && (
                <div className="glass rounded-3xl p-5 space-y-3">
                  {forecast.categories
                    .sort((a, b) => b.predicted_amount - a.predicted_amount)
                    .map((c) => (
                      <div key={c.category} className="flex items-center justify-between text-sm">
                        <span className="capitalize text-ink-soft">{c.category}</span>
                        <span className="tabular ink-strong">₹{c.predicted_amount.toLocaleString()}</span>
                      </div>
                    ))}
                </div>
              )}
            </div>
            
          </div>
        </div>
      </main>
    </ProtectedRoute>
  );
}