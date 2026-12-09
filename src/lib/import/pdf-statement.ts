import { extractIndianMerchant } from "@/lib/aa/client";
import { parseFlexibleDate, type ParsedStatementTx } from "@/lib/import/csv-statement";
import { ValidationError } from "@/lib/security/errors";
import type { TransactionType } from "@prisma/client";

const DATE_PREFIX_RE =
  /^(\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|\d{1,2}[-\s][A-Za-z]{3}[-\s]\d{2,4}|\d{4}[-/]\d{1,2}[-/]\d{1,2})\b/;

const AMOUNT_TOKEN_RE =
  /(?:^|\s)([0-9]{1,3}(?:,[0-9]{2,3})*\.[0-9]{2}|[0-9]+\.[0-9]{2})(?:\s*(Cr|Dr))?(?=\s|$)/gi;

export function parseStatementPdfLines(lines: string[]): ParsedStatementTx[] {
  // Merge wrapped narration lines onto their preceding date-started transaction line
  const mergedLines: string[] = [];
  for (const raw of lines) {
    const line = raw.replace(/\s+/g, " ").trim();
    if (!line) continue;
    if (DATE_PREFIX_RE.test(line)) {
      mergedLines.push(line);
    } else if (mergedLines.length > 0 && !/^(page\s+\d+|statement|account|opening|closing)/i.test(line)) {
      mergedLines[mergedLines.length - 1] += ` ${line}`;
    }
  }

  const transactions: ParsedStatementTx[] = [];
  let prevBalance: number | null = null;

  for (const line of mergedLines) {
    const dateMatch = line.match(DATE_PREFIX_RE);
    if (!dateMatch) continue;

    const date = parseFlexibleDate(dateMatch[1]);
    if (!date) continue;

    const rest = line.slice(dateMatch[0].length).trim();
    const matches = Array.from(rest.matchAll(AMOUNT_TOKEN_RE));
    if (matches.length === 0) continue;

    const firstAmtIdx = matches[0].index ?? rest.length;
    const description = rest.slice(0, firstAmtIdx).trim() || "Bank Statement Entry";

    const parsedNums = matches.map((m) => ({
      value: Number(m[1].replace(/,/g, "")),
      tag: m[2]?.toLowerCase() ?? null,
    }));

    let amount = 0;
    let type: TransactionType = "EXPENSE";
    let currentBalance: number | null = null;

    if (parsedNums.length >= 2) {
      // Last number on Indian bank statements is almost always Closing Balance
      currentBalance = parsedNums[parsedNums.length - 1].value;
      const candidateAmt = parsedNums[parsedNums.length - 2].value;
      const candidateTag = parsedNums[parsedNums.length - 2].tag;
      amount = candidateAmt;

      if (candidateTag === "cr") {
        type = "INCOME";
      } else if (candidateTag === "dr") {
        type = "EXPENSE";
      } else if (prevBalance !== null) {
        type = currentBalance > prevBalance ? "INCOME" : "EXPENSE";
      } else if (
        /\b(salary|interest|refund|cashback|credit|cr)\b|^(neft|imps|rtgs)\/in\b/i.test(
          description
        )
      ) {
        type = "INCOME";
      }
      prevBalance = currentBalance;
    } else {
      amount = parsedNums[0].value;
      const tag = parsedNums[0].tag;
      if (
        tag === "cr" ||
        /\b(salary|interest|refund|cashback|credit)\b|^(neft|imps|rtgs)\/in\b/i.test(
          description
        )
      ) {
        type = "INCOME";
      }
    }

    if (!Number.isFinite(amount) || amount <= 0) continue;

    transactions.push({
      date,
      merchant: extractIndianMerchant(description),
      description: description.slice(0, 220),
      amount: Number(amount.toFixed(2)),
      type,
    });
  }

  return transactions;
}

export async function extractPdfStatementTransactions(
  buffer: Uint8Array,
  password?: string
): Promise<ParsedStatementTx[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");

  let doc;
  try {
    const loadingTask = pdfjs.getDocument({
      data: buffer,
      password: password || undefined,
      useWorkerFetch: false,
    });
    doc = await loadingTask.promise;
  } catch (err) {
    const errObj = err as { name?: string; code?: number; message?: string };
    if (errObj?.name === "PasswordException") {
      if (errObj.code === 2) {
        throw new ValidationError(
          "Incorrect PDF password. Please check and try again."
        );
      }
      throw new ValidationError(
        "This PDF is password-protected. Enter the statement password to unlock it."
      );
    }
    throw new ValidationError(
      errObj?.message || "Unable to read PDF file. Ensure it is a valid bank statement PDF."
    );
  }

  const allLines: string[] = [];

  for (let pageNum = 1; pageNum <= doc.numPages; pageNum += 1) {
    const page = await doc.getPage(pageNum);
    const content = await page.getTextContent();

    // Group text items by rounded Y coordinate so columns stay on the same line
    const lineBuckets = new Map<number, Array<{ x: number; text: string }>>();
    for (const item of content.items) {
      if (!("str" in item) || !item.str.trim()) continue;
      const transform = item.transform as number[];
      const x = transform[4] ?? 0;
      const y = Math.round((transform[5] ?? 0) / 3) * 3;
      const bucket = lineBuckets.get(y) ?? [];
      bucket.push({ x, text: item.str });
      lineBuckets.set(y, bucket);
    }

    const sortedYs = Array.from(lineBuckets.keys()).sort((a, b) => b - a);
    for (const y of sortedYs) {
      const items = lineBuckets.get(y)!.sort((a, b) => a.x - b.x);
      allLines.push(items.map((i) => i.text).join(" "));
    }
  }

  return parseStatementPdfLines(allLines);
}
