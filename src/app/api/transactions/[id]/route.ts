import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/auth";
import { prisma } from "@/lib/db/prisma";
import {
  ForbiddenError,
  handleApiError,
  NotFoundError,
  successResponse,
} from "@/lib/security/errors";
import { transactionUpdateSchema } from "@/lib/validation/schemas";
import { deleteTransaction, updateTransaction } from "@/services/transaction.service";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;

    const tx = await prisma.transaction.findUnique({
      where: { id },
      include: { category: true, account: true },
    });
    if (!tx) throw new NotFoundError("Transaction not found");
    if (tx.userId !== user.id) throw new ForbiddenError();

    return successResponse({ ...tx, amount: Number(tx.amount) }, "Transaction retrieved");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = transactionUpdateSchema.parse(body);

    const updated = await updateTransaction(user.id, id, parsed);
    return successResponse(updated, "Transaction updated");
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

    const deleted = await deleteTransaction(user.id, id);
    return successResponse(deleted, "Transaction deleted");
  } catch (error) {
    return handleApiError(error);
  }
}

