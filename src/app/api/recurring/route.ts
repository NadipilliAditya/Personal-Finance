import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/auth";
import { handleApiError, successResponse } from "@/lib/security/errors";
import { recurringCreateSchema } from "@/lib/validation/schemas";
import { createRecurring, listRecurring } from "@/services/recurring.service";

export async function GET() {
  try {
    const user = await requireUser();
    const items = await listRecurring(user.id);
    return successResponse(items, "Recurring transactions retrieved");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    const body = await req.json();
    const parsed = recurringCreateSchema.parse(body);

    const created = await createRecurring(user.id, parsed);
    return successResponse(created, "Recurring transaction created", 201);
  } catch (error) {
    return handleApiError(error);
  }
}

