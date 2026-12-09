import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/auth";
import { handleApiError, successResponse } from "@/lib/security/errors";
import { syncAaConsent, syncAllUserAaConsents } from "@/services/aa.service";

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    const body = (await req.json().catch(() => ({}))) as { consentId?: string };

    if (body.consentId) {
      const result = await syncAaConsent(user.id, body.consentId);
      return successResponse(result, "Account Aggregator consent synced");
    }

    const result = await syncAllUserAaConsents(user.id);
    return successResponse(result, "All Indian bank consents synced");
  } catch (error) {
    return handleApiError(error);
  }
}
