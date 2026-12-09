import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/auth";
import { handleApiError, successResponse } from "@/lib/security/errors";
import { budgetUpdateSchema } from "@/lib/validation/schemas";
import { deleteBudget, updateBudget } from "@/services/budget.service";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = budgetUpdateSchema.parse(body);

    const updated = await updateBudget(user.id, id, parsed);
    return successResponse(updated, "Budget updated");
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

    const deleted = await deleteBudget(user.id, id);
    return successResponse(deleted, "Budget deleted");
  } catch (error) {
    return handleApiError(error);
  }
}

