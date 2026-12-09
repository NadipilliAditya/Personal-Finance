import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/auth";
import { extractPdfStatementTransactions } from "@/lib/import/pdf-statement";
import {
  handleApiError,
  successResponse,
  ValidationError,
} from "@/lib/security/errors";
import { importStatementTransactions } from "@/services/transaction.service";

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    const formData = await req.formData();

    const file = formData.get("file");
    const accountId = String(formData.get("accountId") || "");
    const password = String(formData.get("password") || "").trim() || undefined;
    const mode = String(formData.get("mode") || "preview");

    if (!(file instanceof File)) {
      throw new ValidationError("Please upload a valid PDF statement file");
    }
    if (file.size > 10 * 1024 * 1024) {
      throw new ValidationError("PDF file must be under 10 MB");
    }

    const buffer = new Uint8Array(await file.arrayBuffer());
    const transactions = await extractPdfStatementTransactions(buffer, password);

    if (transactions.length === 0) {
      throw new ValidationError(
        "No transactions could be detected in this PDF. Try exporting as CSV from NetBanking if this is a scanned image PDF."
      );
    }

    if (mode === "preview") {
      return successResponse(
        { transactions },
        `Detected ${transactions.length} transaction(s) from PDF`
      );
    }

    if (!accountId) {
      throw new ValidationError("Target account is required");
    }

    const result = await importStatementTransactions(
      user.id,
      accountId,
      transactions.slice(0, 2000)
    );

    return successResponse(
      result,
      `Imported ${result.importedCount} transaction(s) from PDF`,
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
