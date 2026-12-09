import { prisma } from "../src/lib/db/prisma";
import { ensureDefaultCategories, ensureDemoAccountUser } from "../src/lib/db/seed-data";

async function main() {
  console.log("Seeding default categories...");
  await ensureDefaultCategories();

  console.log("Seeding demo user and 6 months of financial data...");
  const demoUser = await ensureDemoAccountUser();
  console.log(`Seeded demo user: ${demoUser.email} (id: ${demoUser.id})`);
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

