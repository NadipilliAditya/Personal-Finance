import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/auth";
import { prisma } from "@/lib/db/prisma";
import { settingsUpdateSchema } from "@/lib/validation/schemas";
import { handleApiError, successResponse } from "@/lib/security/errors";

export async function GET() {
  try {
    const user = await requireUser();
    const [dbUser, prefs] = await Promise.all([
      prisma.user.findUnique({
        where: { id: user.id },
        select: { id: true, name: true, email: true, createdAt: true },
      }),
      prisma.userPreferences.findUnique({ where: { userId: user.id } }),
    ]);

    return successResponse(
      {
        user: dbUser,
        preferences: prefs ?? {
          currency: "USD",
          theme: "system",
          timezone: "UTC",
          demoMode: false,
        },
      },
      "Settings retrieved"
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireUser();
    const body = await req.json();
    const parsed = settingsUpdateSchema.parse(body);

    if (parsed.name) {
      await prisma.user.update({
        where: { id: user.id },
        data: { name: parsed.name },
      });
    }

    const prefs = await prisma.userPreferences.upsert({
      where: { userId: user.id },
      update: {
        ...(parsed.currency ? { currency: parsed.currency } : {}),
        ...(parsed.theme ? { theme: parsed.theme } : {}),
        ...(parsed.timezone ? { timezone: parsed.timezone } : {}),
      },
      create: {
        userId: user.id,
        currency: parsed.currency ?? "USD",
        theme: parsed.theme ?? "system",
        timezone: parsed.timezone ?? "UTC",
      },
    });

    return successResponse(prefs, "Settings updated");
  } catch (error) {
    return handleApiError(error);
  }
}

