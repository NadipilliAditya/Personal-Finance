import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { prisma } from "@/lib/db/prisma";
import { DashboardShell } from "@/components/layout/dashboard-shell";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }

  const prefs = await prisma.userPreferences.findUnique({
    where: { userId: session.user.id },
    select: { demoMode: true },
  });

  return (
    <DashboardShell demoMode={prefs?.demoMode ?? false}>
      {children}
    </DashboardShell>
  );
}

