import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/auth";
import { syncAaConsent } from "@/services/aa.service";

export async function GET(req: NextRequest) {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;
  try {
    const user = await requireUser();
    const consentId =
      req.nextUrl.searchParams.get("id") ||
      req.nextUrl.searchParams.get("consentId");

    if (!consentId) {
      return NextResponse.redirect(
        new URL("/dashboard/accounts?aa_status=missing_consent", baseUrl)
      );
    }

    const result = await syncAaConsent(user.id, consentId);
    const target = new URL("/dashboard/accounts", baseUrl);
    target.searchParams.set("aa_status", result.status.toLowerCase());
    target.searchParams.set("aa_accounts", String(result.accountsSynced));
    return NextResponse.redirect(target);
  } catch {
    return NextResponse.redirect(
      new URL("/dashboard/accounts?aa_status=error", baseUrl)
    );
  }
}
