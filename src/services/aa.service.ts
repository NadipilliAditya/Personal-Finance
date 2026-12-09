import { prisma } from "@/lib/db/prisma";
import {
  createSetuConsent,
  createSetuDataSession,
  fetchSetuFips,
  getSetuConsentStatus,
  getSetuSessionData,
  isAaConfigured,
  normalizeAaTransaction,
  type SetuFiAccountPayload,
} from "@/lib/aa/client";
import {
  ExternalServiceError,
  NotFoundError,
  ValidationError,
} from "@/lib/security/errors";
import { resolveCategoryIdForTransaction } from "./transaction.service";
import type { AaConsentStatus } from "@prisma/client";

export async function listIndianBanks() {
  return fetchSetuFips();
}

export async function listAaConsents(userId: string) {
  return prisma.aaConsent.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });
}

export async function initiateAaConsent(
  userId: string,
  input: {
    aaHandle: string;
    fipIds?: string[];
  }
) {
  if (!isAaConfigured()) {
    throw new ValidationError(
      "RBI Account Aggregator (Setu) credentials are not configured. Add SETU_CLIENT_ID, SETU_CLIENT_SECRET, and SETU_PRODUCT_INSTANCE_ID to .env."
    );
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(
    /\/+$/,
    ""
  );
  const redirectUrl = `${appUrl}/api/aa/consent/callback`;

  try {
    const consent = await createSetuConsent({
      aaHandle: input.aaHandle,
      redirectUrl,
      fipIds: input.fipIds,
    });

    const saved = await prisma.aaConsent.create({
      data: {
        userId,
        consentId: consent.id,
        aaHandle: input.aaHandle,
        status: "PENDING",
        redirectUrl: consent.url,
        fipIds: input.fipIds ?? [],
      },
    });

    return {
      consentId: saved.consentId,
      redirectUrl: consent.url,
      status: saved.status,
    };
  } catch (err) {
    throw new ExternalServiceError(
      err instanceof Error
        ? `Account Aggregator error: ${err.message}`
        : "Unable to initiate RBI Account Aggregator consent"
    );
  }
}

function mapConsentStatus(status: string): AaConsentStatus {
  const upper = status.toUpperCase();
  if (upper === "ACTIVE") return "ACTIVE";
  if (upper === "REJECTED") return "REJECTED";
  if (upper === "REVOKED") return "REVOKED";
  if (upper === "EXPIRED") return "EXPIRED";
  return "PENDING";
}

async function ingestFiAccounts(
  userId: string,
  consentId: string,
  accounts: SetuFiAccountPayload[]
) {
  let accountsSynced = 0;
  let transactionsAdded = 0;

  for (const accPayload of accounts) {
    const acc = accPayload.data?.account;
    const fipId = accPayload.fipId || "AA-FIP";
    const fipName = accPayload.fipName || fipId.replace(/-FIP$/i, "");
    const masked =
      acc?.maskedAccNumber || accPayload.maskedAccNumber || "XXXX";
    const linkedRef =
      acc?.linkedAccRef ||
      accPayload.linkRefNumber ||
      `${fipId}_${masked}`;

    const institution = await prisma.financialInstitution.upsert({
      where: { institutionId: `aa_${fipId}` },
      update: { name: fipName },
      create: { institutionId: `aa_${fipId}`, name: fipName },
    });

    const summary = acc?.summary;
    const balance = Number(summary?.currentBalance ?? 0);
    const currency = summary?.currency || "INR";
    const subtype = (summary?.type || acc?.type || accPayload.accType || "savings").toLowerCase();
    const maskLast4 = masked.slice(-4);

    const existingAcc = await prisma.connectedAccount.findUnique({
      where: {
        userId_accountId: {
          userId,
          accountId: `aa_${linkedRef}`,
        },
      },
    });

    const connectedAccount = existingAcc
      ? await prisma.connectedAccount.update({
          where: { id: existingAcc.id },
          data: {
            aaConsentId: consentId,
            aaFipId: fipId,
            balance,
            availableBalance: balance,
            currency,
            isActive: true,
            syncStatus: "SUCCESS",
            syncError: null,
            lastSyncedAt: new Date(),
          },
        })
      : await prisma.connectedAccount.create({
          data: {
            userId,
            institutionId: institution.id,
            aaConsentId: consentId,
            aaFipId: fipId,
            accountId: `aa_${linkedRef}`,
            name: `${fipName} (${maskLast4})`,
            officialName: `${fipName} ${subtype.toUpperCase()}`,
            mask: maskLast4,
            type: "depository",
            subtype,
            currency,
            balance,
            availableBalance: balance,
            isActive: true,
            isDemo: false,
            syncStatus: "SUCCESS",
            lastSyncedAt: new Date(),
          },
        });

    accountsSynced += 1;

    const rawTxs = acc?.transactions?.transaction ?? [];
    for (const rawTx of rawTxs) {
      const normalized = normalizeAaTransaction(rawTx);
      const categoryId = await resolveCategoryIdForTransaction(
        userId,
        normalized.merchant,
        normalized.description,
        normalized.type
      );

      const existingTx = await prisma.transaction.findUnique({
        where: {
          userId_aaTransactionId: {
            userId,
            aaTransactionId: normalized.aaTransactionId,
          },
        },
      });

      if (!existingTx) {
        await prisma.transaction.create({
          data: {
            userId,
            accountId: connectedAccount.id,
            aaTransactionId: normalized.aaTransactionId,
            merchant: normalized.merchant,
            description: normalized.description,
            amount: normalized.amount,
            currency: normalized.currency,
            date: normalized.date,
            postedDate: normalized.date,
            categoryId,
            type: normalized.type,
            pending: false,
            source: "ACCOUNT_AGGREGATOR",
            isDemo: false,
          },
        });
        transactionsAdded += 1;
      }
    }
  }

  return { accountsSynced, transactionsAdded };
}

export async function syncAaConsent(userId: string, consentId: string) {
  if (!isAaConfigured()) {
    throw new ValidationError(
      "RBI Account Aggregator (Setu) credentials are not configured."
    );
  }

  const consentRecord = await prisma.aaConsent.findFirst({
    where: { userId, consentId },
  });
  if (!consentRecord) {
    throw new NotFoundError("Account Aggregator consent not found");
  }

  const detail = await getSetuConsentStatus(consentId);
  const mappedStatus = mapConsentStatus(detail.status);

  await prisma.aaConsent.update({
    where: { id: consentRecord.id },
    data: { status: mappedStatus },
  });

  if (mappedStatus !== "ACTIVE") {
    return {
      consentId,
      status: mappedStatus,
      accountsSynced: 0,
      transactionsAdded: 0,
    };
  }

  const session = await createSetuDataSession(consentId, 6);
  // Poll briefly for FI data readiness (Setu sandbox/UAT typically completes quickly)
  let sessionData = await getSetuSessionData(session.id);
  for (let attempt = 0; attempt < 4 && !sessionData.payload?.length; attempt += 1) {
    await new Promise((r) => setTimeout(r, 1500));
    sessionData = await getSetuSessionData(session.id);
  }

  const result = await ingestFiAccounts(
    userId,
    consentId,
    sessionData.payload ?? []
  );

  await prisma.aaConsent.update({
    where: { id: consentRecord.id },
    data: {
      dataSessionId: session.id,
      lastSyncedAt: new Date(),
    },
  });

  return {
    consentId,
    status: mappedStatus,
    ...result,
  };
}

export async function syncAllUserAaConsents(userId: string) {
  const consents = await prisma.aaConsent.findMany({
    where: { userId, status: { in: ["PENDING", "ACTIVE"] } },
  });

  let accountsSynced = 0;
  let transactionsAdded = 0;

  for (const consent of consents) {
    const res = await syncAaConsent(userId, consent.consentId);
    accountsSynced += res.accountsSynced;
    transactionsAdded += res.transactionsAdded;
  }

  return { consentsChecked: consents.length, accountsSynced, transactionsAdded };
}
