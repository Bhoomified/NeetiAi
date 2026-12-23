"use client";
import { useState } from "react";
import { api, confirmTouch } from "@/lib/api";
import { statement, normalized, type Expense } from "@/lib/statement";

export default function StatementImport({
  refresh,
}: {
  refresh: () => Promise<void>;
}) {
  const [rows, setRows] = useState<Expense[]>([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const selected = rows.filter((r) => r.selected);
  const total = selected.reduce((sum, r) => sum + r.paise, 0);

  async function preview(file: File) {
    setRows([]);
    setBusy(true);
    try {
      if (file.size > 1000000) throw Error("Choose a CSV under 1 MB.");
      const { expenses, skipped } = statement(await file.text());
      setRows(expenses);
      setStatus(skipped + " credits or empty amounts excluded.");
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Unable to read CSV.");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setBusy(true);
    try {
      const res = await api("/import/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv_text: normalized(selected) }),
      });
      const result = await res.json();
      if (!res.ok) return setStatus(result.detail);
      setStatus(
        `Added ${result.added} expenses. Skipped ${result.skipped} matching rows.`,
      );
      setRows(rows.filter((r) => !r.selected));
      confirmTouch();
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="glass rounded-2xl p-5">
      <summary className="cursor-pointer font-semibold">
        Import a bank statement · CSV
      </summary>
      <fieldset disabled={busy} className="min-w-0 space-y-4 mt-4 text-sm">
        <p>
          Choose an INR CSV with Date, Narration, Debit and Credit, or Date,
          Description, Amount and Dr/Cr. Dates can be day-first or YYYY-MM-DD.
          The original date,merchant_raw,amount expense format also works.
        </p>
        <p>
          Preview stays in this browser. Remove personal details from
          descriptions and uncheck transfers or payments you already logged.
          Only selected dates, descriptions and amounts are sent.
        </p>
        <input
          aria-label="Bank statement CSV"
          className="max-w-full"
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void preview(file);
            e.target.value = "";
          }}
        />
        <p role="status">{busy ? "Working…" : status}</p>
        {rows.length > 0 && (
          <>
            <button
              className="underline"
              onClick={() =>
                setRows(rows.map((r) => ({ ...r, selected: !selected.length })))
              }
            >
              {selected.length ? "Clear selection" : "Select all"}
            </button>
            <div className="max-h-72 overflow-auto space-y-2">
              {rows.map((r, i) => (
                <div
                  key={i}
                  className="flex flex-wrap gap-2 bg-white/70 items-center p-2 rounded-xl"
                >
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={r.selected}
                      onChange={() =>
                        setRows(
                          rows.map((x) =>
                            x === r ? { ...x, selected: !r.selected } : x,
                          ),
                        )
                      }
                    />
                    {r.date}
                  </label>
                  <input
                    className="p-2 flex-1 min-w-24 max-w-full rounded-lg"
                    aria-label={"Description " + (i + 1)}
                    maxLength={160}
                    value={r.merchant}
                    onChange={(e) =>
                      setRows(
                        rows.map((x) =>
                          x === r ? { ...x, merchant: e.target.value } : x,
                        ),
                      )
                    }
                  />
                  <span>₹{(r.paise / 100).toFixed(2)}</span>
                </div>
              ))}
            </div>
            <p>
              Choose up to 100 at a time. Matching date, description and amount
              in imports count once. Enter identical repeat purchases manually.
            </p>
            <button
              disabled={
                !selected.length ||
                selected.length > 100 ||
                selected.some((r) => !r.merchant.trim())
              }
              className="rounded-full bg-forest text-white px-5 py-3 disabled:opacity-50"
              onClick={save}
            >
              Import {selected.length} · ₹{(total / 100).toFixed(2)}
            </button>
            <button
              className="ml-4 underline"
              onClick={() => {
                setRows([]);
                setStatus("");
              }}
            >
              Discard
            </button>
          </>
        )}
      </fieldset>
    </details>
  );
}
