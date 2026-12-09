import { NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/auth";
import { clearDemoDataForUser, seedDemoDataForUser } from "@/lib/db/seed-data";
import { handleApiError, successResponse } from "@/lib/security/errors";

const toggleSchema = z.object({
  enabled: z.boolean(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    const body = await req.json();
    const { enabled } = toggleSchema.parse(body);

    if (enabled) {
      await seedDemoDataForUser(user.id);
    } else {
      await clearDemoDataForUser(user.id);
    }

    return successResponse(
      { demoMode: enabled },
      enabled ? "Demo Mode enabled with sample financial data" : "Demo Mode disabled"
    );
  } catch (error) {
    return handleApiError(error);
  }
}

