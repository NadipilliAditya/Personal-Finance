import { NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/auth";
import { handleApiError, successResponse } from "@/lib/security/errors";
import { exchangePlaidPublicToken } from "@/services/plaid.service";

const exchangeSchema = z.object({
  publicToken: z.string().min(1, "Public token is required"),
  institution: z
    .object({
      institution_id: z.string().optional(),
      name: z.string().optional(),
    })
    .optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    const body = await req.json();
    const parsed = exchangeSchema.parse(body);

    const result = await exchangePlaidPublicToken(
      user.id,
      parsed.publicToken,
      parsed.institution
    );

    return successResponse(result, "Bank account connected successfully");
  } catch (error) {
    return handleApiError(error);
  }
}

