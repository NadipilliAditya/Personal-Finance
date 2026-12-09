import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getPlaidClient, isPlaidConfigured } from "@/lib/plaid/client";
import { handleApiError, successResponse, UnauthorizedError } from "@/lib/security/errors";
import { syncPlaidAccounts } from "@/services/plaid.service";

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const verificationHeader = req.headers.get("plaid-verification");

    if (isPlaidConfigured()) {
      if (!verificationHeader) {
        throw new UnauthorizedError("Missing Plaid-Verification header");
      }
      // Decode JWT header kid and verify via Plaid webhookVerificationKeyGet in production
      const parts = verificationHeader.split(".");
      if (parts.length !== 3) {
        throw new UnauthorizedError("Invalid Plaid-Verification token format");
      }
      try {
        const headerJson = JSON.parse(
          Buffer.from(parts[0], "base64url").toString("utf8")
        ) as { kid?: string };
        if (headerJson.kid) {
          await getPlaidClient().webhook.getVerificationKey({
            key_id: headerJson.kid,
          });
        }
      } catch {
        throw new UnauthorizedError("Invalid Plaid webhook signature");
      }
    }

    const payload = JSON.parse(rawBody) as {
      webhook_type?: string;
      webhook_code?: string;
      item_id?: string;
      error?: { error_code?: string; error_message?: string };
    };

    if (!payload.item_id) {
      return successResponse({ received: true }, "Webhook acknowledged");
    }

    const account = await prisma.connectedAccount.findFirst({
      where: { plaidItemId: payload.item_id },
      select: { userId: true },
    });

    if (!account) {
      return successResponse({ received: true }, "Item not registered");
    }

    if (
      payload.webhook_type === "TRANSACTIONS" &&
      (payload.webhook_code === "SYNC_UPDATES_AVAILABLE" ||
        payload.webhook_code === "DEFAULT_UPDATE" ||
        payload.webhook_code === "INITIAL_UPDATE")
    ) {
      await syncPlaidAccounts(account.userId);
    } else if (
      payload.webhook_type === "ITEM" &&
      payload.webhook_code === "ERROR"
    ) {
      await prisma.connectedAccount.updateMany({
        where: { plaidItemId: payload.item_id },
        data: {
          syncStatus:
            payload.error?.error_code === "ITEM_LOGIN_REQUIRED"
              ? "REAUTH_REQUIRED"
              : "ERROR",
          syncError: payload.error?.error_message ?? "Institution connection error",
        },
      });
    }

    return successResponse({ received: true }, "Webhook processed");
  } catch (error) {
    return handleApiError(error);
  }
}

