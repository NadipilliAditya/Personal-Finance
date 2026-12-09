import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { handleApiError, successResponse, UnauthorizedError } from "@/lib/security/errors";
import { syncGmailBankAlerts } from "@/services/gmail-sync.service";
import { syncPlaidAccounts } from "@/services/plaid.service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const cronSecret = process.env.CRON_SECRET;
    const authHeader = req.headers.get("authorization");

    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
      throw new UnauthorizedError("Invalid or missing CRON_SECRET");
    }

    const [plaidUsers, gmailUsers] = await Promise.all([
      prisma.connectedAccount.findMany({
        where: { isActive: true, plaidItemId: { not: null } },
        select: { userId: true },
        distinct: ["userId"],
      }),
      prisma.user.findMany({
        where: {
          OR: [
            { encryptedGoogleRefreshToken: { not: null } },
            { encryptedGoogleAccessToken: { not: null } },
          ],
        },
        select: { id: true },
      }),
    ]);

    const userIds = new Set<string>([
      ...plaidUsers.map((u) => u.userId),
      ...gmailUsers.map((u) => u.id),
    ]);

    let plaidSynced = 0;
    let gmailSynced = 0;
    const errors: Array<{ userId: string; source: string; message: string }> = [];

    for (const userId of userIds) {
      if (plaidUsers.some((u) => u.userId === userId)) {
        try {
          const res = await syncPlaidAccounts(userId);
          plaidSynced += res.addedTransactions;
        } catch (err) {
          errors.push({
            userId,
            source: "plaid",
            message: err instanceof Error ? err.message : "Plaid sync failed",
          });
        }
      }

      if (gmailUsers.some((u) => u.id === userId)) {
        try {
          const res = await syncGmailBankAlerts(userId);
          gmailSynced += res.addedTransactions;
        } catch (err) {
          errors.push({
            userId,
            source: "gmail",
            message: err instanceof Error ? err.message : "Gmail sync failed",
          });
        }
      }
    }

    return successResponse(
      {
        usersProcessed: userIds.size,
        plaidTransactionsAdded: plaidSynced,
        gmailTransactionsAdded: gmailSynced,
        errorCount: errors.length,
        errors,
      },
      "Scheduled background sync completed"
    );
  } catch (error) {
    return handleApiError(error);
  }
}
