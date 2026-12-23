"use client";
import { useEffect, useState } from "react";
import { api, confirmTouch } from "@/lib/api";

type Bill = {
  id: number;
  label: string;
  amount_paise: number;
  frequency: string;
  next_due: string;
};
type Quote = {
  daily: number;
  available: number;
  days: number;
  reserved: number;
  shortfall: number;
  bills: { label: string; count: number; paise: number }[];
};
const money = (p: number) =>
  (p / 100).toLocaleString("en-IN", { style: "currency", currency: "INR" });
const cash = (form: FormData, field: string) =>
  Math.round(Number(form.get(field)) * 100);
const input = "mt-1 border border-hairline p-3 rounded-xl w-full bg-white/80";
const button =
  "bg-forest rounded-full text-white py-3 px-5 disabled:opacity-50";

export default function Planner({ refresh }: { refresh: () => Promise<void> }) {
  const [bills, setBills] = useState<Bill[]>([]);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function load() {
    const response = await api("/planning/bills");
    if (response.ok) setBills(await response.json());
    else setNotice("Bills unavailable. Refresh before planning.");
  }
  useEffect(() => {
    void load();
  }, []);

  async function submit(
    path: string,
    payload?: object,
    form?: HTMLFormElement,
  ) {
    setQuote(null);
    setBusy(true);
    setNotice("");
    try {
      const res = await api("/planning/" + path, {
        method: payload ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) return setNotice(data.detail);
      if (path === "safe-to-spend") setQuote(data);
      else {
        form?.reset();
        await load();
        if (data.recorded) await refresh();
      }
      confirmTouch();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="glass p-5 sm:p-8 rounded-3xl space-y-4 text-sm">
      <h2 className="font-display text-3xl text-forest">Safe to spend</h2>
      <p>
        Use your current balance after payments. We hold back your buffer and
        unpaid bills through payday, including overdue bills. Future income
        stays out of the estimate.
      </p>
      <fieldset disabled={busy} className="min-w-0 space-y-5">
        <form
          onChange={() => setQuote(null)}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void submit("safe-to-spend", {
              balance_paise: cash(f, "balance"),
              buffer_paise: cash(f, "buffer"),
              payday: f.get("payday"),
            });
          }}
          className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
        >
          <label>
            Balance now (₹)
            <input
              name="balance"
              required
              type="number"
              min="0"
              step=".01"
              className={input}
            />
          </label>
          <label>
            Buffer (₹)
            <input
              name="buffer"
              required
              type="number"
              min="0"
              step=".01"
              defaultValue="0"
              className={input}
            />
          </label>
          <label>
            Next income date
            <input name="payday" type="date" required className={input} />
          </label>
          <button className={button}>Calculate daily limit</button>
        </form>
        {quote && (
          <div
            role="status"
            className="bg-forest text-white rounded-2xl p-5 space-y-2"
          >
            <p className="font-display text-3xl">
              {money(quote.daily)} per day
            </p>
            <p>
              {money(quote.available)} for {quote.days} days ·{" "}
              {money(quote.reserved)} for bills
            </p>
            {quote.bills.map((b, i) => (
              <p key={i}>
                {b.label} × {b.count} · {money(b.paise)}
              </p>
            ))}
            {quote.shortfall > 0 && (
              <strong className="block text-amber-200">
                Short by {money(quote.shortfall)} for bills and buffer. Check
                essential payments first.
              </strong>
            )}
            <p className="text-xs">
              Snapshot only. Update your balance and recalculate after spending.
            </p>
          </div>
        )}
        <h3 className="font-display text-xl">Recurring expenses</h3>
        <p>
          Choose the first unpaid date. “Log paid” adds an expense today. Use
          “Already logged” for an imported payment. Both move the due date
          forward. No money is transferred.
        </p>
        {bills.map((b) => (
          <div
            key={b.id}
            className="flex flex-wrap gap-3 items-center border-b border-hairline pb-3"
          >
            <div className="flex-1 min-w-40 break-words">
              <strong>
                {b.label} · {money(b.amount_paise)}
              </strong>
              <p>
                {b.frequency} · Due {b.next_due}
              </p>
            </div>
            <button
              className="underline py-2"
              onClick={() =>
                submit("bills/" + b.id + "/paid", {
                  due: b.next_due,
                  record: true,
                })
              }
            >
              Log paid
            </button>
            <button
              className="underline py-2"
              onClick={() =>
                submit("bills/" + b.id + "/paid", {
                  due: b.next_due,
                  record: false,
                })
              }
            >
              Already logged
            </button>
            <button
              className="text-rust py-2"
              onClick={() => {
                if (
                  confirm(
                    "Stop reserving for " +
                      b.label +
                      "? Past expenses will stay.",
                  )
                )
                  void submit("bills/" + b.id);
              }}
            >
              Stop
            </button>
          </div>
        ))}
        <form
          className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void submit(
              "bills",
              {
                label: f.get("label"),
                amount_paise: cash(f, "cost"),
                frequency: f.get("frequency"),
                next_due: f.get("due"),
              },
              e.currentTarget,
            );
          }}
        >
          <label>
            Bill name
            <input
              name="label"
              required
              maxLength={80}
              placeholder="Rent"
              className={input}
            />
          </label>
          <label>
            Cost (₹)
            <input
              name="cost"
              type="number"
              min=".01"
              step=".01"
              required
              className={input}
            />
          </label>
          <label>
            Repeats
            <select name="frequency" className={input}>
              <option value="monthly">Monthly</option>
              <option value="weekly">Weekly</option>
            </select>
          </label>
          <label>
            Next due
            <input name="due" type="date" required className={input} />
          </label>
          <button className={button}>Add bill</button>
        </form>
      </fieldset>
      {notice && (
        <p role="alert" className="text-rust">
          {notice}
        </p>
      )}
    </section>
  );
}
