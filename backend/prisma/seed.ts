import {
  AiDataStatus,
  AiScore,
  CommentStatus,
  EntityStatus,
  EntityType,
  PrismaClient,
  ReportStatus,
  RoleName,
  Severity,
  SourceType,
  VoteType,
} from '@prisma/client';
import bcrypt from 'bcryptjs';
import fs from 'fs/promises';
import path from 'path';
import 'dotenv/config';

const prisma = new PrismaClient();

function requireSeedEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable ${name}. Set it in backend/.env before running npm run db:seed.`);
  }
  return value;
}

async function main() {
  const seedAdminEmail = requireSeedEnv("SEED_ADMIN_EMAIL");
  const seedAdminPassword = requireSeedEnv("SEED_ADMIN_PASSWORD");
  const seedDemoUserEmail = requireSeedEnv("SEED_DEMO_USER_EMAIL");
  const seedDemoUserPassword = requireSeedEnv("SEED_DEMO_USER_PASSWORD");
  const seedSecondDemoUserEmail = requireSeedEnv("SEED_SECOND_DEMO_USER_EMAIL");
  const seedSecondDemoUserPassword = requireSeedEnv("SEED_SECOND_DEMO_USER_PASSWORD");
  const adminPassword = await bcrypt.hash(seedAdminPassword, 12);
  const demoPassword = await bcrypt.hash(seedDemoUserPassword, 12);
  const secondDemoPassword = await bcrypt.hash(seedSecondDemoUserPassword, 12);

  const demoEvidenceFilename = 'demo-evidence.png';
  const uploadDir = path.resolve(process.env.UPLOAD_DIR || './uploads');
  await fs.mkdir(uploadDir, { recursive: true });
  await fs.writeFile(
    path.join(uploadDir, demoEvidenceFilename),
    Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64')
  );

  const userRole = await prisma.role.upsert({
    where: { name: RoleName.USER },
    update: {},
    create: { name: RoleName.USER },
  });

  const adminRole = await prisma.role.upsert({
    where: { name: RoleName.ADMIN },
    update: {},
    create: { name: RoleName.ADMIN },
  });


  await prisma.user.upsert({
    where: { email: seedAdminEmail },
    update: {},
    create: {
      email: seedAdminEmail,
      username: 'admin',
      passwordHash: adminPassword,
      fullName: 'Administrator',
      roleId: adminRole.id,
    },
  });

  const demoUser = await prisma.user.upsert({
    where: { email: seedDemoUserEmail },
    update: { username: 'demo_user', fullName: 'Demo User', roleId: userRole.id },
    create: {
      email: seedDemoUserEmail,
      username: 'demo_user',
      passwordHash: demoPassword,
      fullName: 'Demo User',
      roleId: userRole.id,
    },
  });

  const secondUser = await prisma.user.upsert({
    where: { email: seedSecondDemoUserEmail },
    update: { username: 'demo_reviewer', fullName: 'Demo Reviewer', roleId: userRole.id },
    create: {
      email: seedSecondDemoUserEmail,
      username: 'demo_reviewer',
      passwordHash: secondDemoPassword,
      fullName: 'Demo Reviewer',
      roleId: userRole.id,
    },
  });

  const entityData = [
    { type: EntityType.PHONE, value: '0900000001', title: 'Demo phone scam', description: 'Demo-only phone number for end-to-end testing.', status: EntityStatus.VERIFIED, severity: Severity.HIGH },
    { type: EntityType.PHONE, value: '0900000002', title: 'Demo phone warning', description: 'Demo-only phone number awaiting more reports.', status: EntityStatus.PENDING, severity: Severity.MEDIUM },
    { type: EntityType.PHONE, value: '0900000003', title: 'Demo safe phone', description: 'Demo-only phone number with safe community votes.', status: EntityStatus.VERIFIED, severity: Severity.LOW },
    { type: EntityType.BANK, value: 'DEMO BANK 0001', title: 'Demo bank account scam', description: 'Demo-only bank identifier for testing.', status: EntityStatus.VERIFIED, severity: Severity.HIGH },
    { type: EntityType.BANK, value: 'DEMO BANK 0002', title: 'Demo bank account', description: 'Demo-only bank identifier awaiting review.', status: EntityStatus.PENDING, severity: Severity.MEDIUM },
    { type: EntityType.BANK, value: 'DEMO BANK 0003', title: 'Demo safe bank account', description: 'Demo-only bank identifier with safe votes.', status: EntityStatus.VERIFIED, severity: Severity.LOW },
    { type: EntityType.EMAIL, value: 'demo.scam01@scamcheck.test', title: 'Demo scam email', description: 'Demo-only email address for testing.', status: EntityStatus.VERIFIED, severity: Severity.HIGH },
    { type: EntityType.EMAIL, value: 'demo.review02@scamcheck.test', title: 'Demo email warning', description: 'Demo-only email address awaiting review.', status: EntityStatus.PENDING, severity: Severity.MEDIUM },
    { type: EntityType.EMAIL, value: 'demo.safe03@scamcheck.test', title: 'Demo safe email', description: 'Demo-only email address with safe votes.', status: EntityStatus.VERIFIED, severity: Severity.LOW },
  ];

  const entities = [];
  for (const data of entityData) {
    entities.push(await prisma.scamEntity.upsert({
      where: { type_value: { type: data.type, value: data.value } },
      update: data,
      create: data,
    }));
  }

  const scamEntity = entities[0];
  const safeEntity = entities[2];
  const noVoteEntity = entities[1];

  for (const entity of entities) {
    await prisma.source.upsert({
      where: { id: -entity.id },
      update: {},
      create: {
        id: -entity.id,
        entityId: entity.id,
        sourceType: SourceType.USER,
        sourceUrl: 'https://example.test/scamcheck-demo',
        description: 'Demo source created for end-to-end testing.',
      },
    });
  }

  const votePlan = [
    [scamEntity, demoUser, VoteType.SCAM],
    [scamEntity, secondUser, VoteType.SCAM],
    [safeEntity, demoUser, VoteType.SAFE],
    [safeEntity, secondUser, VoteType.SAFE],
  ] as const;
  for (const [entity, user, voteType] of votePlan) {
    await prisma.vote.upsert({
      where: { userId_entityId: { userId: user.id, entityId: entity.id } },
      update: { voteType },
      create: { userId: user.id, entityId: entity.id, voteType },
    });
  }

  const report = await prisma.report.findFirst({ where: { userId: demoUser.id, entityId: scamEntity.id, title: 'Demo report' } });
  const demoReport = report ?? await prisma.report.create({
    data: {
      userId: demoUser.id,
      entityId: scamEntity.id,
      title: 'Demo report',
      content: 'Demo report for testing the report review flow.',
      status: ReportStatus.PENDING,
    },
  });

  const comment = await prisma.comment.findFirst({ where: { userId: demoUser.id, entityId: scamEntity.id, content: 'Demo comment for end-to-end testing.' } })
    ?? await prisma.comment.create({
      data: {
        userId: demoUser.id,
        entityId: scamEntity.id,
        content: 'Demo comment for end-to-end testing.',
        status: CommentStatus.APPROVED,
      },
    });
  const reply = await prisma.commentReply.findFirst({ where: { commentId: comment.id, userId: secondUser.id } });
  if (!reply) {
    await prisma.commentReply.create({ data: { commentId: comment.id, userId: secondUser.id, content: 'Demo reply for end-to-end testing.' } });
  }

  const evidence = await prisma.evidence.findFirst({ where: { userId: demoUser.id, entityId: scamEntity.id, reportId: demoReport.id } });
  if (!evidence) {
    await prisma.evidence.create({
      data: {
        userId: demoUser.id,
        entityId: scamEntity.id,
        reportId: demoReport.id,
        imagePath: `/uploads/${demoEvidenceFilename}`,
        description: 'Demo evidence image for end-to-end testing only.',
      },
    });
  } else {
    await prisma.evidence.update({
      where: { id: evidence.id },
      data: {
        imagePath: `/uploads/${demoEvidenceFilename}`,
        description: 'Demo evidence image for end-to-end testing only.',
      },
    });
  }

  await prisma.notification.upsert({
    where: { id: -demoUser.id },
    update: {},
    create: { id: -demoUser.id, userId: demoUser.id, title: 'Demo notification', message: 'Demo notification for end-to-end testing.' },
  });

  await prisma.aiCollectedData.upsert({
    where: { id: -1 },
    update: {},
    create: {
      id: -1,
      type: EntityType.EMAIL,
      value: 'demo.ai@scamcheck.test',
      content: 'Demo AI collected content for admin display testing.',
      source: 'DEMO',
      sourceUrl: 'https://example.test/scamcheck-ai-demo',
      aiScore: AiScore.HIGH,
      status: AiDataStatus.PENDING,
      collectedAt: new Date('2026-08-19T00:00:00.000Z'),
    },
  });

  console.log('Seed completed.');
  console.log('Admin: admin@scamcheck.vn / admin123');
  console.log('Demo user: demo.user@scamcheck.test / demo1234');
  console.log(`Demo entities: ${entities.length}; no-vote entity id=${noVoteEntity.id}`);
  console.log(`Roles: USER (id=${userRole.id}), ADMIN (id=${adminRole.id})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
