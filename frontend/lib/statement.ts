import Papa from "papaparse";

export type Expense = {
  date: string;
  merchant: string;
  paise: number;
  selected: boolean;
};
const clean = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

function dateISO(raw: string) {
  const m = raw.trim().match(/^(\d{1,4})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (!m) throw Error();
  const [, a, month, b] = m;
  const [year, day] =
    a.length === 4 ? [a, b] : [b.length === 2 ? "20" + b : b, a];
  const iso = [year, month.padStart(2, "0"), day.padStart(2, "0")].join("-");
  if (new Date(iso).toISOString().slice(0, 10) !== iso) throw Error();
  return iso;
}

function paise(raw: string) {
  const s = raw.replace(/^(?:INR|₹)\s*/i, "").trim();
  if (!s || s === "-") return 0;
  if (
    !/^-?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(
      s,
    )
  )
    throw Error();
  const value = Math.round(Number(s.replaceAll(",", "")) * 100);
  if (Math.abs(value) > 1e10) throw Error();
  return value;
}

export function statement(text: string) {
  const parsed = Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), {
    skipEmptyLines: "greedy",
    delimitersToGuess: [",", "\t", ";"],
  });
  if (parsed.errors.length)
    throw Error("Check the CSV delimiter and quoted fields.");
  const [header, ...rows] = parsed.data;
  const names = (header || []).map(clean);
  const find = (...options: string[]) =>
    names.findIndex((n) => options.includes(n));
  const date = find(
    "date",
    "txndate",
    "transactiondate",
    "postingdate",
    "trandate",
  );
  const merchant = find(
    "merchant",
    "merchantraw",
    "narration",
    "description",
    "particulars",
    "transactionremarks",
    "remarks",
    "transactiondetails",
  );
  const debit = find(
    "debit",
    "debitamount",
    "withdrawal",
    "withdrawals",
    "withdrawalamt",
    "withdrawalamount",
    "debitinr",
    "withdrawalamtinr",
    "withdrawalamountinr",
  );
  const credit = find(
    "credit",
    "creditamount",
    "deposit",
    "deposits",
    "depositamt",
    "depositamount",
    "creditinr",
    "depositamtinr",
    "depositamountinr",
  );
  const amount = find("amount", "amountinr", "transactionamount");
  const direction = find(
    "drcr",
    "crdr",
    "debitcredit",
    "creditdebit",
    "type",
    "transactiontype",
  );
  const simple = names.join(",") === "date,merchantraw,amount";
  if (
    date < 0 ||
    merchant < 0 ||
    (debit < 0 && (amount < 0 || (!simple && direction < 0)))
  ) {
    throw Error(
      "Use Date, Narration, Debit, Credit or Date, Description, Amount, Dr/Cr. Remove bank headings above the column names.",
    );
  }
  const expenses: Expense[] = [];
  let skipped = 0;
  rows.forEach((row, i) => {
    try {
      if (row.length !== names.length) throw Error();
      const cell = (index: number) => row[index]?.trim() || "";
      const value = paise(cell(debit >= 0 ? debit : amount));
      if (debit >= 0) {
        if (value && paise(cell(credit))) throw Error();
      } else if (!simple) {
        const kind = clean(cell(direction));
        if (["credit", "cr", "c"].includes(kind)) {
          skipped++;
          return;
        }
        if (!["debit", "dr", "d"].includes(kind)) throw Error();
      }
      if (!value) {
        skipped++;
        return;
      }
      if (simple && value < 0) throw Error();
      const label = cell(merchant);
      if (!label || label.length > 160) throw Error();
      expenses.push({
        date: dateISO(cell(date)),
        merchant: label,
        paise: Math.abs(value),
        selected: true,
      });
    } catch {
      throw Error(
        "Check date, amounts and debit direction on data row " + (i + 1) + ".",
      );
    }
  });
  if (!expenses.length) throw Error("No debits found.");
  return { expenses, skipped };
}

export function normalized(rows: Expense[]) {
  return Papa.unparse([
    ["date", "merchant_raw", "amount"],
    ...rows.map((r) => [r.date, r.merchant.trim(), (r.paise / 100).toFixed(2)]),
  ]);
}
