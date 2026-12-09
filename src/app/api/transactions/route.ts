import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/auth";
import { handleApiError, successResponse } from "@/lib/security/errors";
import { transactionCreateSchema } from "@/lib/validation/schemas";
import { createTransaction, listTransactions } from "@/services/transaction.service";
import type { TransactionType } from "@prisma/client";

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();
    const { searchParams } = req.nextUrl;

    const data = await listTransactions(user.id, {
      search: searchParams.get("search") || undefined,
      categoryId: searchParams.get("categoryId") || undefined,
      accountId: searchParams.get("accountId") || undefined,
      type: (searchParams.get("type") as TransactionType) || undefined,
      from: searchParams.get("from") || undefined,
      to: searchParams.get("to") || undefined,
      sortBy: (searchParams.get("sortBy") as "date" | "amount") || "date",
      sortOrder: (searchParams.get("sortOrder") as "asc" | "desc") || "desc",
      page: Number(searchParams.get("page") || 1),
      limit: Number(searchParams.get("limit") || 20),
    });

    return successResponse(data, "Transactions retrieved");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    const body = await req.json();
    const parsed = transactionCreateSchema.parse(body);

    const tx = await createTransaction(user.id, parsed);
    return successResponse(tx, "Transaction created", 201);
  } catch (error) {
    return handleApiError(error);
  }
}

