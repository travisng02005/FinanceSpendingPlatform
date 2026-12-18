// Parses transaction exports from Chase and Capital One into spending rows.
// Only money going out is kept (amount > 0); payments, refunds, deposits and transfers between your own
// accounts are skipped. Money sent to people (Zelle, Venmo, ...) or to investment accounts is kept under
// the Transfers category.

export type BankFormat = "chase-card" | "chase-checking" | "capitalone-card" | "capitalone-checking";

export interface ParsedRow {
  date: string; // YYYY-MM-DD
  merchant: string;
  description: string; // raw bank description
  amount: number; // positive = money spent
  category: string | null; // mapped from the bank's category, if it had one we recognise
}

export interface ParseResult {
  format: BankFormat;
  rows: ParsedRow[];
  skipped: { reason: string; count: number }[];
}

export class CsvFormatError extends Error {}

/** RFC 4180 CSV: quoted fields, escaped quotes (""), CRLF or LF line endings. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const src = text.replace(/^\uFEFF/, "");

  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQuotes) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') inQuotes = false;
      else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field); field = "";
      rows.push(row); row = [];
    } else field += c;
  }
  if (field !== "" || row.length > 0) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((f) => f.trim() !== ""));
}

const norm = (h: string) => h.trim().toLowerCase();

function detectFormat(headers: string[]): BankFormat {
  const has = (...names: string[]) => names.every((n) => headers.includes(n));
  if (has("transaction date", "post date", "description", "amount")) return "chase-card";
  if (has("details", "posting date", "description", "amount")) return "chase-checking";
  if (has("transaction date", "posted date", "description", "debit", "credit")) return "capitalone-card";
  if (has("transaction description", "transaction date", "transaction type", "transaction amount")) return "capitalone-checking";
  throw new CsvFormatError(
    `Unrecognised CSV columns (${headers.join(", ")}). Expected a Chase or Capital One transaction export.`
  );
}

/** Accepts YYYY-MM-DD, M/D/YYYY and M/D/YY. */
export function parseDate(raw: string): string | null {
  const s = raw.trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
  if (!m) return null;
  const year = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${year}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
}

function parseAmount(raw: string): number | null {
  const s = raw.trim().replace(/[$,]/g, "");
  if (s === "") return null;
  const negative = /^\(.*\)$/.test(s); // accounting style (12.34)
  const n = Number(s.replace(/[()]/g, ""));
  return Number.isFinite(n) ? (negative ? -n : n) : null;
}

const TRAILING_DATE = /\s(\d{2})\/(\d{2})$/;
const MAX_POSTING_LAG_DAYS = 10;

/**
 * Checking exports only carry the posting date, so weekend card purchases land on Monday. Chase puts the
 * real purchase date at the end of the description ("JINGHE JAPANESE RESTAUR DALLAS TX   09/26"); use it
 * when it falls shortly before the posting date, otherwise keep the posting date.
 */
export function purchaseDate(description: string, posted: string): string {
  const m = description.trim().match(TRAILING_DATE);
  if (!m) return posted;
  const [py, pm] = [Number(posted.slice(0, 4)), Number(posted.slice(5, 7))];
  const year = Number(m[1]) > pm ? py - 1 : py; // a December purchase posted in January
  const candidate = `${year}-${m[1]}-${m[2]}`;
  const lagDays = (Date.parse(posted) - Date.parse(candidate)) / 86_400_000;
  return lagDays >= 0 && lagDays <= MAX_POSTING_LAG_DAYS ? candidate : posted;
}

/** Strips payment-processor prefixes and store numbers so recurring charges group under one merchant. */
export function cleanMerchant(description: string): string {
  let s = description.trim().replace(/\s+/g, " ").replace(TRAILING_DATE, "");
  s = s.replace(/^(SQ|TST|SP|PY|PAYPAL|DD|IC|GOOGLE|APPLE\.COM\/BILL)\s?\*\s?/i, "");
  s = s.replace(/^(POS|DEBIT CARD) (PURCHASE|DEBIT)( -)?\s+/i, "");
  s = s.replace(/\s+#?\d{3,}.*$/, ""); // trailing store / reference numbers
  s = s.replace(/\*[A-Z0-9]{4,}$/i, ""); // AMZN Mktp US*2K3AB12C0
  s = s.trim();
  if (!s) return description.trim();
  // Title-case shouty bank descriptions, keeping short all-caps tokens like "CVS" or "MKT".
  if (s === s.toUpperCase()) {
    s = s.split(" ").map((w) => (w.length <= 3 && /^[A-Z]+$/.test(w) ? w : w[0] + w.slice(1).toLowerCase())).join(" ");
  }
  return s;
}

// Bank category → app category (see the categories table in db/schema.sql).
const CATEGORY_MAP: Record<string, string> = {
  // Chase
  "food & drink": "Dining",
  groceries: "Groceries",
  gas: "Transport",
  automotive: "Transport",
  travel: "Travel",
  shopping: "Shopping",
  entertainment: "Entertainment",
  "bills & utilities": "Utilities",
  "health & wellness": "Health",
  home: "Housing",
  // Capital One
  dining: "Dining",
  grocery: "Groceries",
  "gas/automotive": "Transport",
  merchandise: "Shopping",
  airfare: "Travel",
  lodging: "Travel",
  "car rental": "Travel",
  "other travel": "Transport", // rideshare, transit, parking
  "phone/cable": "Utilities",
  internet: "Utilities",
  utilities: "Utilities",
  "health care": "Health",
};

const mapCategory = (raw: string | undefined) => (raw ? CATEGORY_MAP[norm(raw)] ?? null : null);

/**
 * Money sent to people or moved into investment accounts. Kept, but in its own category that analytics
 * leave out (see services/transactions.ts).
 */
export const TRANSFER_CATEGORY = "Transfers";
const PERSON_TO_PERSON_PATTERN =
  /^(zelle payment to|venmo\s+payment|apple cash sent|apple cash balance|paypal\s+transfer|cash app)/i;

// Brokerage contributions, with a fixed display name because their descriptions vary.
const INVESTMENT_TRANSFERS: { pattern: RegExp; merchant: string }[] = [
  { pattern: /FID BKG SVC/i, merchant: "Fidelity (Moneyline)" },
];

/**
 * "Zelle payment to TIMMY NGO JPM99c1bhl1a" → "Zelle payment to Timmy Ngo" and
 * "VENMO PAYMENT 1052262741782 WEB ID: 3264681992" → "Venmo Payment", so repeat payees group together.
 */
function transferMerchant(description: string): string {
  const words = description.trim().split(/\s+/);
  const firstRef = words.findIndex((w, i) => i > 0 && /\d/.test(w)); // reference ids and everything after
  return words
    .slice(0, firstRef === -1 ? undefined : firstRef)
    .map((w) => (w === w.toUpperCase() && w.length > 3 ? w[0] + w.slice(1).toLowerCase() : w))
    .join(" ");
}

// Checking-account debits that move money between your own accounts. Counting them would double-count
// spending that also appears on an imported card statement.
const TRANSFER_PATTERN =
  /(credit crd|crd autopay|card ?services|epay|autopay|mobile pmt|online pmt|capital one.*(pymt|pmt)|chase card|payment to chase|online transfer|transfer to|zelle payment to .* (savings|checking))/i;

export function parseBankCsv(text: string): ParseResult {
  const table = parseCsv(text);
  if (table.length === 0) throw new CsvFormatError("The file is empty.");
  const headers = table[0].map(norm);
  const format = detectFormat(headers);
  const col = (row: string[], name: string) => row[headers.indexOf(name)] ?? "";

  const rows: ParsedRow[] = [];
  const skipped = new Map<string, number>();
  const skip = (reason: string) => skipped.set(reason, (skipped.get(reason) ?? 0) + 1);

  for (const row of table.slice(1)) {
    let dateRaw: string, description: string, spend: number | null, bankCategory: string | undefined;

    switch (format) {
      case "chase-card": {
        dateRaw = col(row, "transaction date");
        description = col(row, "description");
        const amt = parseAmount(col(row, "amount"));
        spend = amt === null ? null : -amt; // purchases are negative
        bankCategory = col(row, "category");
        break;
      }
      case "chase-checking": {
        dateRaw = col(row, "posting date");
        description = col(row, "description");
        const amt = parseAmount(col(row, "amount"));
        spend = amt === null ? null : -amt;
        if (spend !== null && spend > 0 && /acct_xfer|loan_pmt/i.test(col(row, "type"))) { skip("transfer or loan payment"); continue; }
        break;
      }
      case "capitalone-card": {
        dateRaw = col(row, "transaction date");
        description = col(row, "description");
        const debit = parseAmount(col(row, "debit"));
        const credit = parseAmount(col(row, "credit"));
        spend = debit ?? (credit === null ? null : -credit); // credits are payments and refunds
        bankCategory = col(row, "category");
        break;
      }
      case "capitalone-checking": {
        dateRaw = col(row, "transaction date");
        description = col(row, "transaction description");
        const amt = parseAmount(col(row, "transaction amount"));
        const isDebit = /debit/i.test(col(row, "transaction type"));
        spend = amt === null ? null : isDebit ? Math.abs(amt) : -Math.abs(amt);
        break;
      }
    }

    const posted = parseDate(dateRaw);
    if (!posted || spend === null || !description.trim()) { skip("unreadable row"); continue; }
    if (spend <= 0) { skip("payment, refund or deposit"); continue; }
    const isChecking = format.endsWith("checking");
    if (isChecking && TRANSFER_PATTERN.test(description)) { skip("transfer or card payment"); continue; }

    const investment = INVESTMENT_TRANSFERS.find((t) => t.pattern.test(description));
    const isTransfer = !!investment || PERSON_TO_PERSON_PATTERN.test(description.trim());
    rows.push({
      date: isChecking ? purchaseDate(description, posted) : posted,
      merchant: investment?.merchant ?? (isTransfer ? transferMerchant(description) : cleanMerchant(description)),
      description: description.trim(),
      amount: Math.round(spend * 100) / 100,
      category: isTransfer ? TRANSFER_CATEGORY : mapCategory(bankCategory),
    });
  }

  return { format, rows, skipped: [...skipped].map(([reason, count]) => ({ reason, count })) };
}

const FORMAT_LABELS: Record<BankFormat, string> = {
  "chase-card": "Chase card",
  "chase-checking": "Chase checking",
  "capitalone-card": "Capital One card",
  "capitalone-checking": "Capital One checking",
};

/**
 * Names the account a file came from, e.g. "Chase checking ••3298". Chase export names start with the
 * last four digits of the account ("Chase3298_Activity_20261218.csv"); other names add no suffix.
 */
export function accountLabel(format: BankFormat, filename = ""): string {
  const last4 = filename.match(/^[A-Za-z]+(\d{4})_/)?.[1];
  return last4 ? `${FORMAT_LABELS[format]} ••${last4}` : FORMAT_LABELS[format];
}
