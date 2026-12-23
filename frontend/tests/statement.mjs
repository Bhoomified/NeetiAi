import test from "node:test";
import assert from "node:assert/strict";
import { statement, normalized } from "../lib/statement.ts";

test("Indian bank headings, BOM, quoted amounts and redaction", () => {
  const { expenses, skipped } = statement(
    '\uFEFFDate,Narration,Withdrawal Amt.,Deposit Amt.,Closing Balance\n29/02/24,"Cafe, tea","1,23,456.70",,987654\n01/03/24,Salary,,1000,988654',
  );
  assert.equal(skipped, 1);
  assert.deepEqual(expenses, [
    {
      date: "2024-02-29",
      merchant: "Cafe, tea",
      paise: 12345670,
      selected: true,
    },
  ]);
  assert.equal(
    normalized(expenses),
    'date,merchant_raw,amount\r\n2024-02-29,"Cafe, tea",123456.70',
  );
});

test("explicit debit marker and numeric credit exclusion", () => {
  const result = statement(
    "Txn Date;Description;Amount;Dr/Cr\n01-02-2025;Uber;₹150.05;DR\n01-02-2025;Rent;23;CR",
  );
  assert.equal(result.skipped, 1);
  assert.equal(result.expenses[0].paise, 15005);
  assert.equal(result.expenses[0].date, "2025-02-01");
});

test("legacy expense file", () => {
  assert.equal(
    statement("date,merchant_raw,amount\n2024-09-01,Shop,50").expenses.length,
    1,
  );
});

test("refuse ambiguous direction, bad dates, malformed amounts and mixed rows", () => {
  for (const input of [
    "Date,Description,Amount\n01/01/24,X,100",
    "Date,Description,Debit,Credit\n01/01/24,X,100,50",
    "date,merchant_raw,amount\n2025-02-29,X,10",
    "date,merchant_raw,amount\n2025-02-28,X,10.231",
    "date,merchant_raw,amount\n2025-02-28,X,-50",
  ])
    assert.throws(() => statement(input));
});
