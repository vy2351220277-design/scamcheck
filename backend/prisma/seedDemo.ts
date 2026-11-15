import {
  AiDataStatus,
  CommentStatus,
  EntityStatus,
  PrismaClient,
  ReportStatus,
  RoleName,
  SourceType,
} from '@prisma/client';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import 'dotenv/config';
import {
  DEMO_AI_DATA,
  DEMO_COMMENTS,
  DEMO_ENTITIES,
  DEMO_MARKER,
  DEMO_REPLIES,
  DEMO_USERS,
  DEMO_VOTES,
} from './demoSeedData';
import { createIfMissing, validateDemoSeedEnvironment } from './demoSeedHelpers';

const prisma = new PrismaClient();
const demoImageFilename = 'scamcheck-demo-placeholder-v1.png';
const demoImagePath = `/uploads/${demoImageFilename}`;
const demoImageBytes = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAUAAAABaAQAAAADh0bJOAAABWElEQVR42u3Uv0tCURjG8e/xR91FvdEiIXqGdh0cFCSz/oCKpmhxbAraG87a1BpN/SkXEhMyUGj3CBJtXRXiFuppqCntcgOX4r7bgQ/v85zlhaVP1QSaSSTowsAw9iYCuczyo0MYwn8Pk0mrmdk5P1vrvxa0H4xGbVZopO2CLQp+0NgTJEJJD+H5Qc/Ygxl4YKRvR0MaKiUU2v8z7+KJSKNlKaQ/tF0sjVHaomr5wWlC6g0qJ27nxXR+XlkiPFIh/HswBtkIt/Hj2rU4urg8sEdmK3d/Gl8/nMrvG8fU8lI442Ebkd/Pb9JX7YbIywXRQ4hpo0B4YIAZYmHHbffr5XyWscBx52GCurhTkCzWgW6TjEMJ4czBEVepsoLR4w2wV1YDaJHaXhBtYCKF8uhZaMCO0FvUMae62uw+pMB0EM/ZrFOs0NXhAQhhCEP464u7agK56fKjlz8fLyOJ0B3iv/YAAAAASUVORK5CYII=',
  'base64',
);

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error;
}

async function ensureDemoImage(uploadDirectory: string): Promise<void> {
  const imagePath = path.join(uploadDirectory, demoImageFilename);
  await fs.mkdir(uploadDirectory, { recursive: true });

  try {
    const existing = await fs.readFile(imagePath);
    if (!existing.equals(demoImageBytes)) {
      throw new Error(`Refusing to overwrite an existing non-demo file at ${imagePath}.`);
    }
    return;
  } catch (error) {
    if (isNodeError(error) && error.code !== 'ENOENT') throw error;
  }

  try {
    await fs.writeFile(imagePath, demoImageBytes, { flag: 'wx' });
  } catch (error) {
    if (!isNodeError(error) || error.code !== 'EEXIST') throw error;
    const existing = await fs.readFile(imagePath);
    if (!existing.equals(demoImageBytes)) {
      throw new Error(`Refusing to overwrite an existing non-demo file at ${imagePath}.`);
    }
  }
}

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required.');

  const { databaseName } = validateDemoSeedEnvironment(process.env, databaseUrl);
  if ((process.env.STORAGE_DRIVER || 'local').toLowerCase() !== 'local') {
    throw new Error('Demo evidence seeding requires STORAGE_DRIVER=local; no remote image storage was modified.');
  }

  await prisma.$connect();
  const [database] = await prisma.$queryRaw<{ databaseName: string }[]>`
    SELECT current_database() AS "databaseName"
  `;
  if (!database || database.databaseName !== databaseName) {
    throw new Error('Connected database does not match the explicitly confirmed DATABASE_URL target.');
  }

  const uploadDirectory = path.resolve(process.env.UPLOAD_DIR || './uploads');
  await ensureDemoImage(uploadDirectory);
  const userPasswordHashes = await Promise.all(
    DEMO_USERS.map(() => bcrypt.hash(randomBytes(32).toString('hex'), 12)),
  );

  await prisma.$transaction(async (tx) => {
    const userRole = await tx.role.upsert({
      where: { name: RoleName.USER },
      update: {},
      create: { name: RoleName.USER },
    });

    const users = [];
    for (const [index, account] of DEMO_USERS.entries()) {
      const existing = await tx.user.findUnique({
        where: { email: account.email },
        include: { role: { select: { name: true } } },
      });
      if (
        existing
        && (
          existing.username !== account.username
          || existing.fullName !== account.fullName
          || existing.role.name !== RoleName.USER
        )
      ) {
        throw new Error(`Refusing to modify a non-demo account at ${account.email}.`);
      }

      const usernameOwner = await tx.user.findUnique({ where: { username: account.username } });
      if (usernameOwner && usernameOwner.email !== account.email) {
        throw new Error(`Refusing to use a demo username already owned by another account: ${account.username}.`);
      }

      const user = await createIfMissing(
        () => Promise.resolve(existing),
        () => tx.user.create({
          data: {
            email: account.email,
            username: account.username,
            passwordHash: userPasswordHashes[index],
            fullName: account.fullName,
            roleId: userRole.id,
          },
        }),
      );
      users.push(user);
    }

    const entities = [];
    for (const definition of DEMO_ENTITIES) {
      const existing = await tx.scamEntity.findUnique({
        where: { type_value: { type: definition.type, value: definition.value } },
      });
      if (existing && !existing.title.startsWith(`${DEMO_MARKER} `)) {
        throw new Error(`Refusing to modify a non-demo entity with value ${definition.value}.`);
      }
      const entity = await createIfMissing(
        () => Promise.resolve(existing),
        () => tx.scamEntity.create({
          data: { ...definition, status: EntityStatus.VERIFIED },
        }),
      );
      entities.push(entity);
    }

    for (const { entity: definition, votes } of DEMO_VOTES) {
      const entity = entities[DEMO_ENTITIES.indexOf(definition)];
      for (const { userIndex, voteType } of votes) {
        await tx.vote.upsert({
          where: { userId_entityId: { userId: users[userIndex].id, entityId: entity.id } },
          update: { voteType },
          create: { userId: users[userIndex].id, entityId: entity.id, voteType },
        });
      }
    }

    const reports = [];
    for (const [index, entity] of entities.entries()) {
      const reportUser = users[index % users.length];
      const title = `${DEMO_MARKER} Báo cáo minh họa #${String(index + 1).padStart(2, '0')}`;
      const content = `${DEMO_MARKER} Bản ghi giả lập phục vụ kiểm tra luồng duyệt báo cáo; không mô tả giao dịch hoặc thiệt hại có thật.`;
      const existing = await tx.report.findFirst({
        where: { entityId: entity.id, userId: reportUser.id, title },
      });
      if (existing && !existing.content.startsWith(DEMO_MARKER)) {
        throw new Error(`Refusing to reuse a non-demo report: ${title}.`);
      }
      reports.push(await createIfMissing(
        () => Promise.resolve(existing),
        () => tx.report.create({
          data: {
            userId: reportUser.id,
            entityId: entity.id,
            title,
            content,
            status: index % 3 === 0 ? ReportStatus.PENDING : ReportStatus.APPROVED,
          },
        }),
      ));

      const sourceDescription = `${DEMO_MARKER} Nguồn giả lập nội bộ; không xuất phát từ Facebook, Threads hoặc website công khai.`;
      const existingSource = await tx.source.findFirst({
        where: {
          entityId: entity.id,
          sourceType: SourceType.USER,
          sourceUrl: null,
          description: sourceDescription,
        },
      });
      await createIfMissing(
        () => Promise.resolve(existingSource),
        () => tx.source.create({
          data: {
            entityId: entity.id,
            sourceType: SourceType.USER,
            sourceUrl: null,
            description: sourceDescription,
          },
        }),
      );
    }

    const commentsByContent = new Map<string, { id: number; entityId: number }>();
    for (const commentDefinition of DEMO_COMMENTS) {
      const entity = entities[DEMO_ENTITIES.indexOf(commentDefinition.entity)];
      const user = users[commentDefinition.userIndex];
      const existing = await tx.comment.findFirst({
        where: {
          entityId: entity.id,
          userId: user.id,
          content: commentDefinition.content,
        },
      });
      if (existing && !existing.content.startsWith(DEMO_MARKER)) {
        throw new Error('Refusing to reuse a non-demo comment.');
      }
      const comment = await createIfMissing(
        () => Promise.resolve(existing),
        () => tx.comment.create({
          data: {
            entityId: entity.id,
            userId: user.id,
            content: commentDefinition.content,
            status: CommentStatus.APPROVED,
          },
        }),
      );
      commentsByContent.set(commentDefinition.content, comment);
    }

    for (const replyDefinition of DEMO_REPLIES) {
      const comment = commentsByContent.get(replyDefinition.content);
      if (!comment) throw new Error('Demo reply references a missing demo comment.');
      const user = users[replyDefinition.replyUserIndex];
      const existing = await tx.commentReply.findFirst({
        where: {
          commentId: comment.id,
          userId: user.id,
          content: replyDefinition.replyContent,
        },
      });
      await createIfMissing(
        () => Promise.resolve(existing),
        () => tx.commentReply.create({
          data: {
            commentId: comment.id,
            userId: user.id,
            content: replyDefinition.replyContent,
          },
        }),
      );
    }

    for (const [index, definition] of DEMO_ENTITIES.entries()) {
      if (index % 3 !== 0) continue;
      const entity = entities[index];
      const commentDefinition = DEMO_COMMENTS.find((item) => item.entity === definition);
      if (!commentDefinition) throw new Error('Demo evidence references a missing demo comment.');
      const comment = commentsByContent.get(commentDefinition.content);
      if (!comment) throw new Error('Demo evidence references a missing persisted comment.');
      const user = users[commentDefinition.userIndex];
      const description = `${DEMO_MARKER} Placeholder minh họa, không phải bằng chứng thật.`;
      const existing = await tx.evidence.findFirst({
        where: {
          entityId: entity.id,
          userId: user.id,
          commentId: comment.id,
          description,
        },
      });
      if (existing && existing.imagePath !== demoImagePath) {
        throw new Error('Refusing to replace existing evidence attached to a demo comment.');
      }
      await createIfMissing(
        () => Promise.resolve(existing),
        () => tx.evidence.create({
          data: {
            entityId: entity.id,
            userId: user.id,
            commentId: comment.id,
            imagePath: demoImagePath,
            description,
          },
        }),
      );
    }

    for (const definition of DEMO_AI_DATA) {
      const existing = await tx.aiCollectedData.findFirst({
        where: { source: 'DEMO', value: definition.value },
      });
      if (existing && !existing.content.startsWith(DEMO_MARKER)) {
        throw new Error(`Refusing to reuse a non-demo AI record: ${definition.value}.`);
      }
      await createIfMissing(
        () => Promise.resolve(existing),
        () => tx.aiCollectedData.create({
          data: {
            ...definition,
            aiScore: definition.aiScore,
            status: AiDataStatus.PENDING,
          },
        }),
      );
    }

    if (reports.length !== DEMO_ENTITIES.length) {
      throw new Error('Demo report plan did not produce the expected record count.');
    }
  }, { maxWait: 10_000, timeout: 60_000 });

  console.log(
    `Demo seed completed: ${DEMO_USERS.length} accounts, ${DEMO_ENTITIES.length} entities, `
    + `${DEMO_VOTES.reduce((count, item) => count + item.votes.length, 0)} planned votes, `
    + `${DEMO_COMMENTS.length} comments, ${DEMO_REPLIES.length} replies, `
    + `${DEMO_ENTITIES.filter((_, index) => index % 3 === 0).length} evidence placeholders, `
    + `${DEMO_AI_DATA.length} AI queue items.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
