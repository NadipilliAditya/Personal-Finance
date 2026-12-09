import { requireUser } from "@/lib/auth/auth";
import { handleApiError, successResponse } from "@/lib/security/errors";
import {
  getGmailSyncStatus,
  syncGmailBankAlerts,
} from "@/services/gmail-sync.service";

export async function GET() {
  try {
    const user = await requireUser();
    const status = await getGmailSyncStatus(user.id);
    return successResponse(status);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST() {
  try {
    const user = await requireUser();
    const result = await syncGmailBankAlerts(user.id);
    return successResponse(
      result,
      `Scanned ${result.scannedEmails} alerts, imported ${result.addedTransactions} transaction(s)`
    );
  } catch (error) {
    return handleApiError(error);
  }
}
