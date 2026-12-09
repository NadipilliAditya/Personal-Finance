import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/auth";
import { prisma } from "@/lib/db/prisma";
import { ensureDefaultCategories } from "@/lib/db/seed-data";
import { categoryCreateSchema } from "@/lib/validation/schemas";
import { ConflictError, handleApiError, successResponse } from "@/lib/security/errors";

export async function GET() {
  try {
    const user = await requireUser();
    await ensureDefaultCategories();

    const categories = await prisma.category.findMany({
      where: { OR: [{ userId: user.id }, { userId: null }] },
      orderBy: [{ isDefault: "desc" }, { name: "asc" }],
    });

    return successResponse(categories, "Categories retrieved");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    const body = await req.json();
    const parsed = categoryCreateSchema.parse(body);

    const existing = await prisma.category.findFirst({
      where: {
        name: { equals: parsed.name, mode: "insensitive" },
        type: parsed.type,
        OR: [{ userId: user.id }, { userId: null }],
      },
    });
    if (existing) {
      throw new ConflictError("A category with this name already exists");
    }

    const created = await prisma.category.create({
      data: {
        userId: user.id,
        name: parsed.name,
        icon: parsed.icon,
        color: parsed.color,
        type: parsed.type,
        isDefault: false,
      },
    });

    return successResponse(created, "Custom category created", 201);
  } catch (error) {
    return handleApiError(error);
  }
}

