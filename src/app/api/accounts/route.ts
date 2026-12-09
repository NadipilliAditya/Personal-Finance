import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/auth";
import { handleApiError, successResponse } from "@/lib/security/errors";
import { manualAccountCreateSchema } from "@/lib/validation/schemas";
import { createManualAccount, listAccounts } from "@/services/plaid.service";

export async function GET() {
  try {
    const user = await requireUser();
    const accounts = await listAccounts(user.id);
    return successResponse(accounts, "Accounts retrieved");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    const body = await req.json();
    const parsed = manualAccountCreateSchema.parse(body);

    const account = await createManualAccount(user.id, parsed);
    return successResponse(account, "Manual account created", 201);
  } catch (error) {
    return handleApiError(error);
  }
}

