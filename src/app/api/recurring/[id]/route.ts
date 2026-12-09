import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/auth";
import { handleApiError, successResponse } from "@/lib/security/errors";
import { recurringUpdateSchema } from "@/lib/validation/schemas";
import { deleteRecurring, updateRecurring } from "@/services/recurring.service";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = recurringUpdateSchema.parse(body);

    const updated = await updateRecurring(user.id, id, parsed);
    return successResponse(updated, "Recurring transaction updated");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;

    const deleted = await deleteRecurring(user.id, id);
    return successResponse(deleted, "Recurring transaction deleted");
  } catch (error) {
    return handleApiError(error);
  }
}

