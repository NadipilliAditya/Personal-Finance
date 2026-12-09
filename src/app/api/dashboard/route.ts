import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/auth";
import { handleApiError, successResponse } from "@/lib/security/errors";
import { getDashboardSummary } from "@/services/analytics.service";
import type { DateRangePreset } from "@/lib/utils/format";

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();
    const { searchParams } = req.nextUrl;
    const range = (searchParams.get("range") as DateRangePreset) || "this_month";
    const from = searchParams.get("from");
    const to = searchParams.get("to");

    const summary = await getDashboardSummary(user.id, range, from, to);
    return successResponse(summary, "Dashboard summary retrieved");
  } catch (error) {
    return handleApiError(error);
  }
}

