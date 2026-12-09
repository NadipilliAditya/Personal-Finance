import { prisma } from "@/lib/db/prisma";
import {
  getPlaidClient,
  getPlaidCountryCodes,
  getPlaidProducts,
  isPlaidConfigured,
  normalizePlaidTransaction,
} from "@/lib/plaid/client";
import { decryptSecret, encryptSecret } from "@/lib/security/encryption";
import {
  ExternalServiceError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/lib/security/errors";
import { resolveCategoryIdForTransaction } from "./transaction.service";

export async function listAccounts(userId: string) {
  const accounts = await prisma.connectedAccount.findMany({
    where: { userId, isActive: true },
    include: {
      institution: { select: { name: true, institutionId: true, logo: true } },
      _count: { select: { transactions: true } },
    },
    orderBy: [{ isDemo: "asc" }, { createdAt: "desc" }],
  });

  return accounts.map((acc) => ({
    id: acc.id,
    name: acc.name,
    officialName: acc.officialName,
    mask: acc.mask,
    type: acc.type,
    subtype: acc.subtype,
    currency: acc.currency,
    balance: Number(acc.balance),
    availableBalance: acc.availableBalance ? Number(acc.availableBalance) : null,
    isActive: acc.isActive,
    isDemo: acc.isDemo,
    isPlaidLinked: Boolean(acc.plaidItemId),
    lastSyncedAt: acc.lastSyncedAt,
    syncStatus: acc.syncStatus,
    syncError: acc.syncError,
    institution: acc.institution,
    transactionCount: acc._count.transactions,
  }));
}

export async function createManualAccount(
  userId: string,
  input: {
    name: string;
    institutionName: string;
    type: string;
    subtype: string;
    balance: number;
    mask?: string;
    currency: string;
  }
) {
  const institutionIdKey = `manual_${input.institutionName.toLowerCase().replace(/[^a-z0-9]/g, "_")}`;
  const institution = await prisma.financialInstitution.upsert({
    where: { institutionId: institutionIdKey },
    update: {},
    create: {
      institutionId: institutionIdKey,
      name: input.institutionName,
    },
  });

  const account = await prisma.connectedAccount.create({
    data: {
      userId,
      institutionId: institution.id,
      accountId: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      name: input.name,
      officialName: input.name,
      mask: input.mask || null,
      type: input.type,
      subtype: input.subtype,
      currency: input.currency,
      balance: input.balance,
      availableBalance: input.balance,
      isActive: true,
      isDemo: false,
      syncStatus: "SUCCESS",
      lastSyncedAt: new Date(),
    },
    include: { institution: true },
  });

  return {
    ...account,
    balance: Number(account.balance),
    availableBalance: account.availableBalance ? Number(account.availableBalance) : null,
    isPlaidLinked: false,
  };
}

export async function createPlaidLinkToken(userId: string) {
  if (!isPlaidConfigured()) {
    throw new ValidationError(
      "Plaid credentials are not configured. Set PLAID_CLIENT_ID and PLAID_SECRET in .env or use Demo Mode."
    );
  }

  try {
    const client = getPlaidClient();
    const response = await client.link.createToken({
      user: { client_user_id: userId },
      client_name: "LedgerFlow Personal Finance",
      products: getPlaidProducts(),
      country_codes: getPlaidCountryCodes(),
      language: "en",
      ...(process.env.PLAID_REDIRECT_URI
        ? { redirect_uri: process.env.PLAID_REDIRECT_URI }
        : {}),
    });
    return { linkToken: response.link_token };
  } catch (err) {
    console.error("[PLAID_LINK_TOKEN_ERROR]", err instanceof Error ? err.message : err);
    throw new ExternalServiceError("Unable to initialize Plaid Link. Verify your Plaid sandbox credentials.");
  }
}

export async function exchangePlaidPublicToken(
  userId: string,
  publicToken: string,
  institutionMeta?: { institution_id?: string; name?: string }
) {
  if (!isPlaidConfigured()) {
    throw new ValidationError("Plaid credentials are not configured.");
  }

  try {
    const client = getPlaidClient();
    const exchangeRes = await client.item.exchangePublicToken({
      public_token: publicToken,
    });

    const accessToken = exchangeRes.access_token;
    const itemId = exchangeRes.item_id;
    const encryptedToken = encryptSecret(accessToken);

    const accountsRes = await client.accounts.get({ access_token: accessToken });

    let institutionDbId: string | null = null;
    const instId = institutionMeta?.institution_id || accountsRes.item.institution_id;
    const instName = institutionMeta?.name || "Connected Bank";

    if (instId) {
      const inst = await prisma.financialInstitution.upsert({
        where: { institutionId: instId },
        update: { name: instName },
        create: { institutionId: instId, name: instName },
      });
      institutionDbId = inst.id;
    }

    const createdAccounts = [];
    for (const acc of accountsRes.accounts) {
      const saved = await prisma.connectedAccount.upsert({
        where: {
          userId_accountId: {
            userId,
            accountId: acc.account_id,
          },
        },
        update: {
          plaidItemId: itemId,
          encryptedAccessToken: encryptedToken,
          balance: acc.balances.current ?? 0,
          availableBalance: acc.balances.available ?? null,
          isActive: true,
          syncStatus: "IDLE",
        },
        create: {
          userId,
          institutionId: institutionDbId,
          plaidItemId: itemId,
          encryptedAccessToken: encryptedToken,
          accountId: acc.account_id,
          name: acc.name,
          officialName: acc.official_name ?? acc.name,
          mask: acc.mask ?? null,
          type: acc.type,
          subtype: acc.subtype ?? null,
          currency: acc.balances.iso_currency_code || "USD",
          balance: acc.balances.current ?? 0,
          availableBalance: acc.balances.available ?? null,
          isActive: true,
          isDemo: false,
          syncStatus: "IDLE",
        },
      });
      createdAccounts.push(saved);
    }

    // Perform initial transaction sync
    await syncPlaidAccounts(userId);

    return {
      itemId,
      accountsConnected: createdAccounts.length,
    };
  } catch (err) {
    console.error("[PLAID_EXCHANGE_ERROR]", err instanceof Error ? err.message : err);
    throw new ExternalServiceError("Failed to connect bank account with Plaid.");
  }
}

export async function syncPlaidAccounts(userId: string, accountId?: string) {
  const accounts = await prisma.connectedAccount.findMany({
    where: {
      userId,
      isActive: true,
      plaidItemId: { not: null },
      encryptedAccessToken: { not: null },
      ...(accountId ? { id: accountId } : {}),
    },
  });

  if (accounts.length === 0) {
    return { syncedAccounts: 0, addedTransactions: 0, modifiedTransactions: 0, removedTransactions: 0 };
  }

  if (!isPlaidConfigured()) {
    throw new ValidationError("Plaid credentials are not configured.");
  }

  const client = getPlaidClient();
  let addedCount = 0;
  let modifiedCount = 0;
  let removedCount = 0;

  // Group by plaidItemId so we sync each Item once
  const byItem = new Map<string, typeof accounts>();
  for (const acc of accounts) {
    if (!acc.plaidItemId) continue;
    const list = byItem.get(acc.plaidItemId) ?? [];
    list.push(acc);
    byItem.set(acc.plaidItemId, list);
  }

  for (const [, itemAccounts] of byItem.entries()) {
    const primary = itemAccounts[0];
    if (!primary.encryptedAccessToken) continue;

    await prisma.connectedAccount.updateMany({
      where: { id: { in: itemAccounts.map((a) => a.id) } },
      data: { syncStatus: "SYNCING", syncError: null },
    });

    try {
      const accessToken = decryptSecret(primary.encryptedAccessToken);

      // Refresh balances
      const balRes = await client.accounts.get({ access_token: accessToken });
      const accountMap = new Map<string, string>();
      for (const acc of itemAccounts) {
        if (acc.accountId) accountMap.set(acc.accountId, acc.id);
      }
      for (const remoteAcc of balRes.accounts) {
        const localId = accountMap.get(remoteAcc.account_id);
        if (localId) {
          await prisma.connectedAccount.update({
            where: { id: localId },
            data: {
              balance: remoteAcc.balances.current ?? 0,
              availableBalance: remoteAcc.balances.available ?? null,
            },
          });
        }
      }

      // Sync transactions using cursor
      let cursor = primary.plaidCursor ?? undefined;
      let hasMore = true;

      while (hasMore) {
        const syncRes = await client.transactions.sync({
          access_token: accessToken,
          cursor,
        });

        for (const added of syncRes.added) {
          const localAccountId = accountMap.get(added.account_id);
          if (!localAccountId) continue;

          const norm = normalizePlaidTransaction(added);
          const categoryId = await resolveCategoryIdForTransaction(
            userId,
            norm.merchant,
            norm.description,
            norm.type,
            null,
            norm.plaidCategories
          );

          await prisma.transaction.upsert({
            where: {
              userId_plaidTransactionId: {
                userId,
                plaidTransactionId: norm.plaidTransactionId,
              },
            },
            update: {
              amount: norm.amount,
              pending: norm.pending,
              merchant: norm.merchant,
              description: norm.description,
              date: norm.date,
            },
            create: {
              userId,
              accountId: localAccountId,
              plaidTransactionId: norm.plaidTransactionId,
              merchant: norm.merchant,
              description: norm.description,
              amount: norm.amount,
              currency: norm.currency,
              date: norm.date,
              categoryId,
              type: norm.type,
              pending: norm.pending,
              source: "PLAID",
              isDemo: false,
            },
          });
          addedCount += 1;
        }

        for (const modified of syncRes.modified) {
          const norm = normalizePlaidTransaction(modified);
          await prisma.transaction.updateMany({
            where: { userId, plaidTransactionId: norm.plaidTransactionId },
            data: {
              amount: norm.amount,
              pending: norm.pending,
              merchant: norm.merchant,
              description: norm.description,
              date: norm.date,
            },
          });
          modifiedCount += 1;
        }

        for (const removed of syncRes.removed) {
          if (removed.transaction_id) {
            await prisma.transaction.deleteMany({
              where: { userId, plaidTransactionId: removed.transaction_id },
            });
            removedCount += 1;
          }
        }

        cursor = syncRes.next_cursor;
        hasMore = syncRes.has_more;
      }

      await prisma.connectedAccount.updateMany({
        where: { id: { in: itemAccounts.map((a) => a.id) } },
        data: {
          plaidCursor: cursor ?? null,
          syncStatus: "SUCCESS",
          lastSyncedAt: new Date(),
          syncError: null,
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Sync failed";
      await prisma.connectedAccount.updateMany({
        where: { id: { in: itemAccounts.map((a) => a.id) } },
        data: {
          syncStatus: msg.includes("ITEM_LOGIN_REQUIRED") ? "REAUTH_REQUIRED" : "ERROR",
          syncError: "Unable to sync with financial institution",
        },
      });
    }
  }

  return {
    syncedAccounts: accounts.length,
    addedTransactions: addedCount,
    modifiedTransactions: modifiedCount,
    removedTransactions: removedCount,
  };
}

export async function disconnectAccount(userId: string, accountId: string) {
  const account = await prisma.connectedAccount.findUnique({
    where: { id: accountId },
  });
  if (!account) throw new NotFoundError("Account not found");
  if (account.userId !== userId) throw new ForbiddenError();

  if (account.plaidItemId && account.encryptedAccessToken && isPlaidConfigured()) {
    const siblings = await prisma.connectedAccount.count({
      where: {
        userId,
        plaidItemId: account.plaidItemId,
        id: { not: account.id },
      },
    });
    if (siblings === 0) {
      try {
        const accessToken = decryptSecret(account.encryptedAccessToken);
        await getPlaidClient().item.remove({ access_token: accessToken });
      } catch (err) {
        console.warn("[PLAID_ITEM_REMOVE_WARN]", err instanceof Error ? err.message : err);
      }
    }
  }

  await prisma.connectedAccount.delete({ where: { id: accountId } });
  return { id: accountId };
}

