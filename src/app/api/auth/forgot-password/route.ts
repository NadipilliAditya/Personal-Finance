import { NextRequest } from "next/server";
import { forgotPasswordSchema } from "@/lib/validation/schemas";
import { handleApiError, successResponse } from "@/lib/security/errors";
import { assertRateLimit } from "@/lib/security/rate-limit";

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for") ?? "local";
    assertRateLimit(`forgot:${ip}`, 5, 60_000);

    const body = await req.json();
    forgotPasswordSchema.parse(body);

    // Always return generic success to prevent email enumeration
    return successResponse(
      { sent: true },
      "If an account exists for this email, password recovery instructions have been sent."
    );
  } catch (error) {
    return handleApiError(error);
  }
}

