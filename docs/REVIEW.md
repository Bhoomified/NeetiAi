# NeetiAi review for Bhoomi

**Decision** — Run a private, synthetic-data demo. Keep real bank statements out until account separation, database access and data rights have been verified in staging. Measure how quickly a student can import a week, correct a mistake and understand what remains. Track how many return next week with consent.

Evidence refers to the original commit 7d81ef3. Paths in the tables abbreviate backend/app as B, frontend as F, B/routers/__init__.py as R, B/schemas/__init__.py as S and F/app/dashboard/page.tsx as D. Findings describe the original code. The action column distinguishes changes on this branch from open work. S1 is critical, S2 high, S3 moderate, S4 low. Effort is relative. † needs real users, representative consented data or real operating measurements. Absence of evidence in Git cannot establish what happened outside Git.

## Founder

| ID | Evidence and assessment | Priority / effort | Action |
|---|---|---|---|
| E1 | PARTIAL · README.md:112,132,142. Synthetic ledger and reported scores exist. Training provenance and real evaluation are missing. | S2 M | Removed production claims. Validate on unseen users and dates. † |
| E2 | PARTIAL · B/ml_recommend.py:6,45,70 and D:379. Synthetic peers confirmed. Generator independence unverified. | S2 S | Removed the endpoint and comparison card. Require observed outcomes before restoring. † |
| E3 | CONFIRMED · R:68 and D:149. Manual entry only. | S2 M | Added bounded CSV import. Test student statement formats before supporting bank exports. † |
| E4 | PARTIAL · B/ml_forecast.py:65,98 and R:117. Four lags needed for full prediction. A fallback already exists. | S2 S | Added history import and first-week guidance. |
| E5 | CONFIRMED · R:217 and F/app/investments/page.tsx:74. Pull-based checks, no scheduled reminders in tree. | S3 M | Weekly overview added. Test opt-in summaries before sending notifications. † |
| E6 | PARTIAL · B/ml_chatbot.py:165, B/ml_rephrase.py:10,22, R:182. Conditional external processing and chat logging. No in-tree rights flow. Legal status undetermined. | S1 L | Stopped external rephrasing and new chat writes. Review existing logs, erasure/export, consent, minors, grievance contact and investment language with Indian counsel. |
| E7 | PARTIAL · README.md:10, .gitattributes:1. No economic evidence or verifiable service quotas. | S3 M | Measure per-active-user CPU, inference, storage and support costs. Test willingness to pay. † |
| E8 | NOT FOUND · README.md:132,142 labels F1. No matching accuracy claim found under F/app or F/components. | S4 S | Preserve evidence labels. |
| E9 | CONFIRMED · R:51,283. Public account creation and sync have competing identity sources. | S1 S | Removed unauthenticated creation. Review existing unlinked records before release. |

## Student

| ID | Evidence and assessment | Priority / effort | Action |
|---|---|---|---|
| U1 | CONFIRMED · D:52,296 and R:68. Review badge had no correction path. | S2 M | Added category editing and dated import. Individual amount/date editing, undo and deletion remain. |
| U2 | CONFIRMED · R:140–185, B/ml_chatbot.py:58,150. No history read, hardcoded savings projection and English templates. | S2 M | Removed projection as actual savings. Follow-ups, Hinglish and language evaluation remain. † |
| U3 | CONFIRMED · B/ml_optimizer.py:47,60. Exposed solver language. | S2 S | Show shortfall and alternatives. Next protect essentials before cuts. |
| U4 | CONFIRMED · F/app/investments/page.tsx:225,278–289. Unexplained label and statistical jargon. | S2 S | Added educational context and omitted raw z-score. Validate comprehension. † |
| U5 | PARTIAL · F/components/NavigationBlocks.tsx:26, FinanceLineArt.tsx:11, D:309. Hover and scroll costs present. F/app/globals.css:39 already respects some reduced motion. | S2 M | Added mobile links, visible controls and motion guards. Complete screen-reader testing. |
| U6 | PARTIAL · D:83,291 and F/app/budget/page.tsx:45. Some states exist. Failed writes could clear input. | S2 S | Shared error handling, retry and guarded writes. Exercise provider failures on every route. |
| U7 | CONFIRMED · B/ml_categorizer.py:11, S:19 and D:210. Fixed taxonomy and INR. | S3 L | Added uncategorized choice. Decide recurring and custom needs with users. † |
| U8 | CONFIRMED · D:327 and B/ml_explain.py:84. Character fragments lack useful context. | S3 S | UI summarizes inputs and manual overrides. Remove unnecessary SHAP work in the interactive path next. |
| U9 | CONFIRMED · R:158. Category totals included all dates despite timeframe extraction. | S1 S | Filtered by Indian calendar boundaries. Unsupported periods ask for clarification. |

## Application engineering

| ID | Evidence and assessment | Priority / effort | Action |
|---|---|---|---|
| D1 | CONFIRMED · R:60,68,90,109,140,274,284. Browser IDs trusted. | S1 M | Verify bearer tokens through Supabase Auth, derive linked identity, enforce ownership on every personal route. Verify hosted RLS separately. |
| D2 | CONFIRMED · R:38–43, B/models/__init__.py:57. Creation timestamp exists but never expires in calculation. | S1 S | Count only current IST week. Add explicit received date later. |
| D3 | PARTIAL · B/database.py:10, B/models/__init__.py:10,15,42. UID indexed, missing composite indexes and migrations. | S2 M | Restrict automatic setup to SQLite. Plan Alembic baseline, duplicate audit, unique watchlist constraint, transaction owner/date index and timezone migration. |
| D4 | CONFIRMED · F/lib/auth-context.tsx:41–52, R:284. Two sync paths, insert race. | S2 S | Single subscription, server retry lookup and collision refusal. |
| D5 | CONFIRMED · D:85 and B/main.py:11. | S2 S | Configurable API URL, origins and shared authenticated client. |
| D6 | PARTIAL · B/ml_chatbot.py:38, B/main.py:20, B/ml_explain.py:20. Eager weights and startup DB work, actual outage history unavailable. | S2 M | Private intent service, deferred explanation import and DB readiness. Measure other model memory. |
| D7 | CONFIRMED · R:103,145–180, B/ml_explain.py:84. Full reads, repeated inference and dense explanation. | S2 M | Single intent call, date-filtered chat, progressive rendering. Add server cursors, aggregation and rate limits. |
| D8 | PARTIAL · S:19,56,95, R:249. Frequency checked in route, amounts unconstrained. | S2 S | Added amount, score, percentage, frequency and length checks. |
| D9 | PARTIAL · backend/requirements.txt:20,36 and B/ml_categorizer.py:8,24. sklearn pinned 1.6.1. Older XGBoost warning reproduced, local httpx path broken. | S2 M | Fixed dependency path. Re-export trusted boosters in native format, verify provenance and remove wrapper monkeypatch. |
| D10 | PARTIAL · B/main.py:25, R:51–302. Basic status exists. No tracked suite or CI. | S2 M | Added ten tests and readiness checks. Add CI, redacted telemetry and domain routers. |
| D11 | CONFIRMED · backend/.env:1 and frontend/.env.local:1–2 were tracked. External chat disclosure cannot be inspected. | S1 S | Untracked both files, provided examples. Rotate exposed DATABASE_URL credentials and any compromised HF_TOKEN. Browser URL and anon key are public config. |
| D12 | CONFIRMED · B/models/__init__.py:15,57. Float currency risks rounding disagreement. | S2 M | Migrate to integer paise with reconciliation against historical totals. |

## ML engineering

| ID | Evidence and assessment | Priority / effort | Action |
|---|---|---|---|
| M1 | PARTIAL · README.md:112, notebooks/data/neetiai_synthetic_transactions (1).csv:1. Split generator and exact per-class findings unavailable. | S2 M | Added reproducible grouped benchmark. Obtain unseen human labels. † |
| M2 | PARTIAL · B/ml_categorizer.py:30, D:36. Closed prediction and heuristic review threshold. Calibration evidence missing. | S2 M | Allow corrections, measure abstention precision and calibration before choosing thresholds. † |
| M3 | PARTIAL · B/ml_forecast.py:57,69,105. Partial weeks and independent outputs confirmed. Exact MAE and training bins unverified. | S2 M | Complete IST weeks, aligned zeros, reconciled categories. Validate rolling windows, missing weeks and interval coverage. † |
| M4 | PARTIAL · B/ml_optimizer.py:13,17,35 and S:56. Hand-set floors, API does accept weights. | S2 M | Add fixed bills, floor overrides, sensitivity and user approval. |
| M5 | PARTIAL · B/ml_chatbot.py:91,99,115, B/ml_categorizer.py:38. False substring matches and bare digits confirmed. Template provenance unknown. | S2 M | Word boundaries, currency context, unrelated-text guard. Test negative examples and Hinglish. † |
| M6 | CONFIRMED · B/ml_rephrase.py:34 and B/ml_chatbot.py:165. Digit sets lose order and meaning. | S2 S | Removed call from live path. |
| M7 | PARTIAL · B/ml_investments.py:23, F/app/investments/page.tsx:105. Client bucketing present, formula and precision unsupported by evaluation files. | S2 M | Centralize mapping. Validate suitability separately before any recommendation. † |
| M8 | PARTIAL · B/ml_investments.py:42,55. Price-only window, no tracked backtest. Specific payout cause unconfirmed. | S2 M | Warn about distributions. Require adjusted series and out-of-time tests. |
| M9 | PARTIAL · B/ml_recommend.py:25,45. Cosine already ignores overall scale. Dividing each vector by its sum leaves cosine unchanged. | S3 M | Disabled comparisons. Evaluate alternative feature weighting against genuine outcomes. † |
| M10 | CONFIRMED · B/ml_explain.py:84. Feature contributions are associations. | S3 S | Avoid causal language and benchmark explanation cost. |
| M11 | CONFIRMED · B/models/__init__.py:50 and README.md:103. No reproducible deployed training pipeline. | S2 L | Record label provenance, version, evaluation and rollback metadata before automated retraining. |
| M12 | CONFIRMED · B/ml_chatbot.py:115. Local probe “cola business upgrade last 3 months” received spending_complaint at 0.942 confidence. | S2 M | Require explicit spending evidence. Build a held-out unrelated-query set. † |

## Prioritized backlog

| Order | IDs | Severity | Effort | Release evidence |
|---|---|---|---|---|
| 1 | D11, D1, D4, E9 | S1 | M | Rotate compromised credentials, verify two real staging accounts, direct DB grants, RLS and token expiry. |
| 2 | E6, U1 | S1 | L | Consent, restricted retention, export, deletion and grievance handling tested with synthetic records. |
| 3 | D2, U9, D12, M3 | S1 | M | Reconcile calendar, currency, import duplicates and missing-history cases with a reference ledger. |
| 4 | D3, D6, D7, D10 | S2 | M | Apply staging migrations, restore a backup and simulate provider outages under load. |
| 5 | E1, E2, M1–M12, U4 | S2 | L | Keep unsupported advice disabled. Publish evaluation and known limits before making performance claims. |
| 6 | E3–E5, E7, U2–U8 | S2 | M | Observe first-week onboarding, correction rate, accessibility and return use. |

## Five gates before real student data

1. Rotate compromised secrets and prove account isolation at API and database layers.
2. Obtain informed consent and support deletion and export.
3. Verify money totals, overlapping imports, calendar boundaries and spending projections.
4. Restore a staging backup and test auth/database downtime.
5. Keep investment advice and peer claims out of the pilot. Validate new models offline against consented, anonymized labels before promotion.

## Experiment log

The CPU text-only logistic baseline used 11,281 synthetic rows and 823 normalized first-token groups. Macro F1 over all labels was 0.9636 for random stratification and 0.9345, 0.9120 and 0.9066 for three group splits. Groups approximate merchants and may merge unrelated names or split aliases. These scores belong to the new baseline alone. Do not compare them directly with the original XGBoost scores from another split. Keep the deployed models unchanged until an identical real-data test supports replacement.

## Follow-up on E3, U7, M4 and D3

The dashboard now previews debit and credit CSV statements locally, supports weekly and monthly bills, and calculates a daily limit using cash on hand, a buffer and unpaid occurrences. The separate optimizer still uses forecast-based floors. The first additive SQL migration covers recurring expenses only. Bank-specific formats, recurring schedule changes, hosting grants, real-world adoption and the remaining release gates still need validation.
