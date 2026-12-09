import { requireUser } from "@/lib/auth/auth";
import { isAaConfigured } from "@/lib/aa/client";
import { handleApiError, successResponse } from "@/lib/security/errors";
import { listIndianBanks } from "@/services/aa.service";

export async function GET() {
  try {
    await requireUser();
    const fips = await listIndianBanks();
    return successResponse({
      configured: isAaConfigured(),
      fips,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
