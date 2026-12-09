import { requireUser } from "@/lib/auth/auth";
import { handleApiError, successResponse } from "@/lib/security/errors";
import { detectRecurringTransactions } from "@/services/recurring.service";

export async function POST() {
  try {
    const user = await requireUser();
    const result = await detectRecurringTransactions(user.id);
    return successResponse(result, "Recurring transaction detection completed");
  } catch (error) {
    return handleApiError(error);
  }
}

