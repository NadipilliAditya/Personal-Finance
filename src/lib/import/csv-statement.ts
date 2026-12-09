import { extractIndianMerchant } from "@/lib/aa/client";
import type { TransactionType } from "@prisma/client";

export interface CsvColumnMapping {
  dateCol: number;
  descriptionCol: number;
  debitCol: number | null;
  creditCol: number | null;
  amountCol: number | null;
  typeCol: number | null;
}

export interface ParsedStatementTx {
  date: string; // YYYY-MM-DD
  merchant: string;
  description: string;
  amount: number;
  type: TransactionType;
}

export function parseCsvMatrix(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  const clean = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\n") {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row);
  }

  return rows;
}

export function parseFlexibleDate(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) {
    const y = Number(iso[1]);
    const m = Number(iso[2]);
    const d = Number(iso[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY (standard Indian bank format)
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (dmy) {
    const d = Number(dmy[1]);
    const m = Number(dmy[2]);
    let y = Number(dmy[3]);
    if (y < 100) y += 2000;
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
  }

  // DD-MMM-YYYY or DD MMM YYYY (e.g., 05-Dec-2026 or 05 Dec 2026)
  const months: Record<string, number> = {
    jan: 1,
    feb: 2,
    mar: 3,
    apr: 4,
    may: 5,
    jun: 6,
    jul: 7,
    aug: 8,
    sep: 9,
    oct: 10,
    nov: 11,
    dec: 12,
  };
  const dMonY = s.match(/^(\d{1,2})[-\s]([A-Za-z]{3})[-\s](\d{2,4})/);
  if (dMonY) {
    const d = Number(dMonY[1]);
    const m = months[dMonY[2].toLowerCase()];
    let y = Number(dMonY[3]);
    if (y < 100) y += 2000;
    if (m && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
  }

  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().split("T")[0];
  }
  return null;
}

function parseNumericAmount(raw?: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[₹$€£,\s]/g, "").replace(/^\((.+)\)$/, "-$1");
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

export function detectColumnMapping(headers: string[]): CsvColumnMapping {
  const norm = headers.map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ""));

  const findIndex = (patterns: string[]) =>
    norm.findIndex((h) => patterns.some((p) => h === p || h.includes(p)));

  const dateCol = Math.max(
    0,
    findIndex(["txndate", "transactiondate", "trandate", "valuedate", "date"])
  );

  const descriptionCol = Math.max(
    0,
    findIndex([
      "narration",
      "particulars",
      "description",
      "transactiondetails",
      "remarks",
      "merchant",
      "details",
    ])
  );

  const debitIdx = findIndex(["debit", "withdrawal", "withdrawalamt", "dr"]);
  const creditIdx = findIndex(["credit", "deposit", "depositamt", "cr"]);
  const amountIdx = findIndex(["amount", "txnamount"]);
  const typeIdx = findIndex(["type", "drcr", "crdr", "transactiontype"]);

  return {
    dateCol,
    descriptionCol: descriptionCol === dateCol && headers.length > 1 ? 1 : descriptionCol,
    debitCol: debitIdx >= 0 ? debitIdx : null,
    creditCol: creditIdx >= 0 ? creditIdx : null,
    amountCol: amountIdx >= 0 ? amountIdx : null,
    typeCol: typeIdx >= 0 && typeIdx !== debitIdx && typeIdx !== creditIdx ? typeIdx : null,
  };
}

export function parseStatementCsv(
  csvText: string,
  customMapping?: Partial<CsvColumnMapping>
): {
  headers: string[];
  mapping: CsvColumnMapping;
  transactions: ParsedStatementTx[];
  skippedRows: number;
} {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) {
    return {
      headers: matrix[0] ?? [],
      mapping: {
        dateCol: 0,
        descriptionCol: 1,
        debitCol: null,
        creditCol: null,
        amountCol: null,
        typeCol: null,
      },
      transactions: [],
      skippedRows: 0,
    };
  }

  // Find the actual header row (skip bank metadata banner lines at top of Indian CSVs)
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(matrix.length, 15); i += 1) {
    const joined = matrix[i].join(" ").toLowerCase();
    if (
      matrix[i].length >= 3 &&
      (joined.includes("date") || joined.includes("narration") || joined.includes("particulars"))
    ) {
      headerRowIdx = i;
      break;
    }
  }

  const headers = matrix[headerRowIdx];
  const detected = detectColumnMapping(headers);
  const mapping: CsvColumnMapping = {
    ...detected,
    ...customMapping,
  };

  const transactions: ParsedStatementTx[] = [];
  let skippedRows = 0;

  for (let i = headerRowIdx + 1; i < matrix.length; i += 1) {
    const row = matrix[i];
    const date = parseFlexibleDate(row[mapping.dateCol] ?? "");
    if (!date) {
      skippedRows += 1;
      continue;
    }

    const description = (row[mapping.descriptionCol] || "").trim() || "Bank Transaction";
    let amount = 0;
    let type: TransactionType = "EXPENSE";

    if (mapping.debitCol !== null || mapping.creditCol !== null) {
      const debitVal = mapping.debitCol !== null ? Math.abs(parseNumericAmount(row[mapping.debitCol])) : 0;
      const creditVal = mapping.creditCol !== null ? Math.abs(parseNumericAmount(row[mapping.creditCol])) : 0;
      if (creditVal > 0 && debitVal === 0) {
        amount = creditVal;
        type = "INCOME";
      } else if (debitVal > 0) {
        amount = debitVal;
        type = "EXPENSE";
      }
    } else if (mapping.amountCol !== null) {
      const rawAmt = parseNumericAmount(row[mapping.amountCol]);
      const typeCell = mapping.typeCol !== null ? (row[mapping.typeCol] || "").toLowerCase() : "";
      if (typeCell.includes("cr") || typeCell.includes("income") || typeCell.includes("credit")) {
        type = "INCOME";
        amount = Math.abs(rawAmt);
      } else if (typeCell.includes("dr") || typeCell.includes("expense") || typeCell.includes("debit")) {
        type = "EXPENSE";
        amount = Math.abs(rawAmt);
      } else {
        type = rawAmt >= 0 ? "INCOME" : "EXPENSE";
        amount = Math.abs(rawAmt);
      }
    }

    if (amount <= 0) {
      skippedRows += 1;
      continue;
    }

    transactions.push({
      date,
      merchant: extractIndianMerchant(description),
      description,
      amount: Number(amount.toFixed(2)),
      type,
    });
  }

  return { headers, mapping, transactions, skippedRows };
}
