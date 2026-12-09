import { prisma } from "@/lib/db/prisma";
import { parseIndianBankAlertEmail } from "@/lib/import/gmail-alerts";
import { decryptSecret, encryptSecret } from "@/lib/security/encryption";
import { ExternalServiceError, ValidationError } from "@/lib/security/errors";
import { resolveCategoryIdForTransaction } from "./transaction.service";

interface GmailMessagePart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailMessagePart[];
}

interface GmailMessageResponse {
  id: string;
  internalDate?: string;
  snippet?: string;
  payload?: {
    headers?: Array<{ name?: string; value?: string }>;
    body?: { data?: string };
    parts?: GmailMessagePart[];
  };
}

function decodeBase64Url(data?: string): string {
  if (!data) return "";
  try {
    return Buffer.from(data, "base64url").toString("utf8");
  } catch {
    return "";
  }
}

function extractBodyText(part?: GmailMessagePart): string {
  if (!part) return "";
  if (part.mimeType === "text/plain" && part.body?.data) {
    return decodeBase64Url(part.body.data);
  }
  if (part.parts) {
    for (const child of part.parts) {
      const found = extractBodyText(child);
      if (found) return found;
    }
  }
  if (part.body?.data) {
    return decodeBase64Url(part.body.data).replace(/<[^>]+>/g, " ");
  }
  return "";
}

async function getValidGoogleAccessToken(userId: string): Promise<string> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      encryptedGoogleAccessToken: true,
      encryptedGoogleRefreshToken: true,
      googleTokenExpiresAt: true,
    },
  });

  if (!user?.encryptedGoogleAccessToken && !user?.encryptedGoogleRefreshToken) {
    throw new ValidationError(
      "Gmail permission is not connected yet. Click 'Connect Indian Banks (Gmail)' to grant read-only bank alert access."
    );
  }

  const nowPlusBuffer = new Date(Date.now() + 60_000);
  if (
    user.encryptedGoogleAccessToken &&
    (!user.googleTokenExpiresAt || user.googleTokenExpiresAt > nowPlusBuffer)
  ) {
    return decryptSecret(user.encryptedGoogleAccessToken);
  }

  if (!user.encryptedGoogleRefreshToken) {
    throw new ValidationError(
      "Google session expired. Please reconnect via 'Connect Indian Banks (Gmail)'."
    );
  }

  const refreshToken = decryptSecret(user.encryptedGoogleRefreshToken);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID || "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  const data = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new ExternalServiceError(
      data.error_description || "Failed to refresh Google Gmail access token"
    );
  }

  await prisma.user.update({
    where: { id: userId },
    data: {
      encryptedGoogleAccessToken: encryptSecret(data.access_token),
      googleTokenExpiresAt: new Date(
        Date.now() + (data.expires_in ?? 3600) * 1000
      ),
    },
  });

  return data.access_token;
}

export async function getGmailSyncStatus(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      encryptedGoogleAccessToken: true,
      encryptedGoogleRefreshToken: true,
    },
  });
  return {
    connected: Boolean(
      user?.encryptedGoogleAccessToken || user?.encryptedGoogleRefreshToken
    ),
  };
}

export async function syncGmailBankAlerts(userId: string) {
  const accessToken = await getValidGoogleAccessToken(userId);

  const query = "(debited OR credited OR spent OR UPI) (Rs OR INR OR ₹) newer_than:90d";
  const listUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${encodeURIComponent(
    query
  )}&maxResults=40`;

  const listRes = await fetch(listUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const listJson = (await listRes.json()) as {
    messages?: Array<{ id: string }>;
    error?: { message?: string };
  };

  if (!listRes.ok) {
    const msg = listJson.error?.message || "Gmail API request failed";
    if (listRes.status === 401 || listRes.status === 403) {
      throw new ValidationError(
        `Gmail access denied (${msg}). Please reconnect Google Sign-In and allow Gmail read-only permission.`
      );
    }
    throw new ExternalServiceError(msg);
  }

  const messageRefs = listJson.messages ?? [];
  let scannedEmails = 0;
  let addedTransactions = 0;
  const touchedAccounts = new Set<string>();

  for (const ref of messageRefs) {
    const msgRes = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(
        ref.id
      )}?format=full`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!msgRes.ok) continue;

    scannedEmails += 1;
    const msg = (await msgRes.json()) as GmailMessageResponse;
    const headers = msg.payload?.headers ?? [];
    const headerVal = (name: string) =>
      headers.find((h) => h.name?.toLowerCase() === name)?.value ?? "";

    const bodyText =
      extractBodyText(msg.payload) || msg.snippet || "";

    const parsed = parseIndianBankAlertEmail({
      messageId: msg.id,
      from: headerVal("from"),
      subject: headerVal("subject"),
      body: bodyText,
      internalDate: msg.internalDate,
    });
    if (!parsed) continue;

    // Match or create Indian Bank ConnectedAccount
    const instIdKey = `in_${parsed.bankName.toLowerCase().replace(/[^a-z0-9]/g, "_")}`;
    const institution = await prisma.financialInstitution.upsert({
      where: { institutionId: instIdKey },
      update: { name: parsed.bankName },
      create: { institutionId: instIdKey, name: parsed.bankName },
    });

    const accountKey = `gmail_${instIdKey}_${parsed.accountMask ?? "primary"}`;
    let account = await prisma.connectedAccount.findFirst({
      where: {
        userId,
        isActive: true,
        OR: [
          { accountId: accountKey },
          ...(parsed.accountMask
            ? [{ mask: parsed.accountMask, institutionId: institution.id }]
            : []),
        ],
      },
    });

    if (!account) {
      account = await prisma.connectedAccount.create({
        data: {
          userId,
          institutionId: institution.id,
          accountId: accountKey,
          name: parsed.accountMask
            ? `${parsed.bankName} (••••${parsed.accountMask})`
            : parsed.bankName,
          officialName: parsed.bankName,
          mask: parsed.accountMask,
          type: "depository",
          subtype: "savings",
          currency: "INR",
          balance: 0,
          isActive: true,
          isDemo: false,
          syncStatus: "SUCCESS",
          lastSyncedAt: new Date(),
        },
      });
    } else {
      await prisma.connectedAccount.update({
        where: { id: account.id },
        data: { lastSyncedAt: new Date(), syncStatus: "SUCCESS" },
      });
    }

    touchedAccounts.add(account.id);

    // Idempotent insert using aaTransactionId = gmail_<messageId>
    const existingTx = await prisma.transaction.findUnique({
      where: {
        userId_aaTransactionId: {
          userId,
          aaTransactionId: parsed.externalId,
        },
      },
    });

    if (!existingTx) {
      const categoryId = await resolveCategoryIdForTransaction(
        userId,
        parsed.merchant,
        parsed.description,
        parsed.type
      );

      await prisma.transaction.create({
        data: {
          userId,
          accountId: account.id,
          aaTransactionId: parsed.externalId,
          merchant: parsed.merchant,
          description: parsed.description,
          amount: parsed.amount,
          currency: "INR",
          date: parsed.date,
          postedDate: parsed.date,
          categoryId,
          type: parsed.type,
          pending: false,
          source: "MANUAL",
          isDemo: false,
        },
      });
      addedTransactions += 1;
    }
  }

  return {
    scannedEmails,
    discoveredAccounts: touchedAccounts.size,
    addedTransactions,
  };
}
