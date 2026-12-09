import { NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/auth";
import { handleApiError, successResponse } from "@/lib/security/errors";
import { syncPlaidAccounts } from "@/services/plaid.service";

const syncSchema = z.object({
  accountId: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    const body = await req.json().catch(() => ({}));
    const { accountId } = syncSchema.parse(body);

    const result = await syncPlaidAccounts(user.id, accountId);
    return successResponse(result, "Accounts synced successfully");
  } catch (error) {
    return handleApiError(error);
  }
}

