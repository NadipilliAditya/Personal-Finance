import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/auth";
import { handleApiError, successResponse } from "@/lib/security/errors";
import { budgetCreateSchema } from "@/lib/validation/schemas";
import { createBudget, listBudgets } from "@/services/budget.service";

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();
    const now = new Date();
    const month = Number(req.nextUrl.searchParams.get("month") || now.getMonth() + 1);
    const year = Number(req.nextUrl.searchParams.get("year") || now.getFullYear());

    const budgets = await listBudgets(user.id, month, year);
    return successResponse(budgets, "Budgets retrieved");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    const body = await req.json();
    const parsed = budgetCreateSchema.parse(body);

    const budget = await createBudget(user.id, parsed);
    return successResponse(budget, "Budget created", 201);
  } catch (error) {
    return handleApiError(error);
  }
}

