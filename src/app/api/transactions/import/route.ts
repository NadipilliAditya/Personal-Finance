import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/auth";
import { handleApiError, successResponse } from "@/lib/security/errors";
import { csvImportSchema } from "@/lib/validation/schemas";
import { importStatementTransactions } from "@/services/transaction.service";

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    const body = await req.json();
    const parsed = csvImportSchema.parse(body);

    const result = await importStatementTransactions(
      user.id,
      parsed.accountId,
      parsed.rows
    );

    return successResponse(
      result,
      `Imported ${result.importedCount} transaction(s)`,
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
