import bcrypt from 'bcryptjs';
import { PrismaClient, UserRole } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('admin123', 12);
  const admin = await prisma.user.upsert({
    where: { email: 'admin@local.crm' },
    update: { name: 'Local CRM Admin', passwordHash, role: UserRole.ADMIN },
    create: { name: 'Local CRM Admin', email: 'admin@local.crm', passwordHash, role: UserRole.ADMIN }
  });

  const team = await prisma.team.upsert({
    where: { name: 'Sales Team' },
    update: { managerId: admin.id },
    create: { name: 'Sales Team', managerId: admin.id }
  });
  await prisma.user.update({ where: { id: admin.id }, data: { teamId: team.id } });

  const stages = [
    ['New', 10, false, false],
    ['Qualified', 35, false, false],
    ['Proposal', 60, false, false],
    ['Negotiation', 80, false, false],
    ['Won', 100, true, false],
    ['Lost', 0, false, true]
  ] as const;
  for (const [position, [name, probability, isWon, isLost]] of stages.entries()) {
    await prisma.pipelineStage.upsert({
      where: { name },
      update: { position, probability, isWon, isLost },
      create: { name, position, probability, isWon, isLost }
    });
  }

  console.log(`Seed complete: ensured admin account ${admin.email} and ${stages.length} pipeline stages.`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
