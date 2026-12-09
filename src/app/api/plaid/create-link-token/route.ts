import { requireUser } from "@/lib/auth/auth";
import { handleApiError, successResponse } from "@/lib/security/errors";
import { createPlaidLinkToken } from "@/services/plaid.service";

export async function POST() {
  try {
    const user = await requireUser();
    const data = await createPlaidLinkToken(user.id);
    return successResponse(data, "Plaid link token created");
  } catch (error) {
    return handleApiError(error);
  }
}

