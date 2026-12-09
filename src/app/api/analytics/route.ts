import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/auth";
import { handleApiError, successResponse } from "@/lib/security/errors";
import { getDetailedAnalytics } from "@/services/analytics.service";
import type { DateRangePreset } from "@/lib/utils/format";

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();
    const { searchParams } = req.nextUrl;
    const range = (searchParams.get("range") as DateRangePreset) || "last_3_months";
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const granularity =
      (searchParams.get("granularity") as "daily" | "weekly" | "monthly") ||
      "monthly";

    const data = await getDetailedAnalytics(
      user.id,
      range,
      from,
      to,
      granularity
    );
    return successResponse(data, "Analytics retrieved");
  } catch (error) {
    return handleApiError(error);
  }
}

