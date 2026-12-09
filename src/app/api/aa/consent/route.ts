import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/auth";
import { handleApiError, successResponse } from "@/lib/security/errors";
import { aaConsentCreateSchema } from "@/lib/validation/schemas";
import { initiateAaConsent, listAaConsents } from "@/services/aa.service";

export async function GET() {
  try {
    const user = await requireUser();
    const consents = await listAaConsents(user.id);
    return successResponse(consents);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    const body = await req.json();
    const parsed = aaConsentCreateSchema.parse(body);
    const result = await initiateAaConsent(user.id, parsed);
    return successResponse(result, "Account Aggregator consent initiated", 201);
  } catch (error) {
    return handleApiError(error);
  }
}
