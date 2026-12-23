"use client";
import { useState } from "react";

type Entry = { category: string | null; amount: number; date: string };
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const palette = ["#ade1c7", "#ffd28d", "#f7a299", "#bcb8ff", "#94dbed", "#e6efb5", "#e7bada", "#e4d8bf", "#d0d4d4"];

export default function Spending({ entries }: { entries: Entry[] }) {
  const [period, setPeriod] = useState("week");
  const offset = 330 * 60000;
  const now = new Date(Date.now() + offset);
  const day = now.getUTCDate();
  const from = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(),
    period === "month" ? 1 : day - (now.getUTCDay() + 6) % 7) - offset;
  const totals = new Map<string, number>();
  let count = 0, total = 0;
  for (const entry of entries) {
    const time = Date.parse(/[Z+]|-\d\d:\d\d$/.test(entry.date) ? entry.date : entry.date + "Z");
    if (time < from) continue;
    const label = entry.category || "uncategorized";
    const paise = Math.round(entry.amount * 100);
    totals.set(label, (totals.get(label) || 0) + paise);
    total += paise;
    count++;
  }
  const sorted = [...totals].sort((a,b) => b[1] - a[1]);
  let start = 0;
  const stops = sorted.map(([,value], i) => {
    const prev = start;
    start += value / total * 100;
    return palette[i % palette.length] + " " + prev + "% " + start + "%";
  });
  return (
    <section className="spend-card grid gap-7 md:grid-cols-2 p-6 sm:p-9 rounded-[2rem] text-white" aria-label="Spending overview">
      <div>
        <div className="flex gap-1 mb-6">
          {["week","month"].map(item => (
            <button key={item} aria-pressed={period === item} onClick={() => setPeriod(item)}
              className="rounded-full px-4 py-2 text-sm aria-pressed:bg-white aria-pressed:text-forest">
              This {item}
            </button>
          ))}
        </div>
        <p className="text-sm text-white/80">Recorded spending · IST</p>
        <p aria-live="polite" className="font-display text-4xl sm:text-5xl my-2 break-words">{money.format(total / 100)}</p>
        <p className="text-sm">{count} {count === 1 ? "entry" : "entries"}</p>
        <a href="#record" className="inline-block mt-6 rounded-full bg-[#ffda99] text-forest font-medium px-5 py-3">+ Log spending</a>
      </div>
      {total > 0 ? <div className="flex flex-wrap justify-center items-center gap-6">
        <div aria-hidden className="w-36 aspect-square rounded-full grid place-items-center" style={{background: "conic-gradient(" + stops.join(",") + ")"}}>
          <div className="w-28 aspect-square rounded-full bg-[#173e37] flex flex-col justify-center text-center">
            <span className="text-2xl">{Math.round(sorted[0][1] / total * 100)}%</span>
            <span className="text-xs capitalize">{sorted[0][0]}</span>
          </div>
        </div>
        <ul className="flex-1 min-w-44 space-y-2 text-sm">
          {sorted.map(([name, amount], i) => <li key={name} className="flex items-center gap-2">
            <span className="rounded-full w-3 h-3" style={{background:palette[i % palette.length]}} />
            <span className="capitalize">{name}</span><span className="ml-auto tabular-nums">{money.format(amount/100)}</span>
          </li>)}
        </ul>
      </div> : <p className="self-center">Log an expense to see your category breakdown here.</p>}
    </section>
  );
}
