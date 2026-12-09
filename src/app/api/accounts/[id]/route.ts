import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/auth";
import { handleApiError, successResponse } from "@/lib/security/errors";
import { disconnectAccount } from "@/services/plaid.service";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const result = await disconnectAccount(user.id, id);
    return successResponse(result, "Account disconnected");
  } catch (error) {
    return handleApiError(error);
  }
}

