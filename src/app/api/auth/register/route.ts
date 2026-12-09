import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db/prisma";
import { seedDemoDataForUser } from "@/lib/db/seed-data";
import { registerSchema } from "@/lib/validation/schemas";
import { ConflictError, handleApiError, successResponse } from "@/lib/security/errors";
import { assertRateLimit } from "@/lib/security/rate-limit";

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for") ?? "local";
    assertRateLimit(`register:${ip}`, 10, 60_000);

    const body = await req.json();
    const parsed = registerSchema.parse(body);

    const existing = await prisma.user.findUnique({
      where: { email: parsed.email },
    });
    if (existing) {
      throw new ConflictError("An account with this email already exists");
    }

    const passwordHash = await bcrypt.hash(parsed.password, 12);

    const user = await prisma.user.create({
      data: {
        name: parsed.name,
        email: parsed.email,
        passwordHash,
        preferences: {
          create: {
            currency: "USD",
            theme: "system",
            timezone: "UTC",
            demoMode: parsed.enableDemo,
          },
        },
      },
      select: { id: true, name: true, email: true, createdAt: true },
    });

    if (parsed.enableDemo) {
      await seedDemoDataForUser(user.id);
    }

    return successResponse(user, "Account created successfully", 201);
  } catch (error) {
    return handleApiError(error);
  }
}

