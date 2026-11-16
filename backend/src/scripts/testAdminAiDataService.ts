import assert from 'node:assert/strict';
import { AiDataStatus } from '@prisma/client';
import { queryAiDataPage } from '../services/adminAiData.service';

async function main() {
  let capturedWhere: unknown;
  let capturedSkip: number | undefined;
  let capturedTake: number | undefined;
  const records = [{ id: 8 }, { id: 7 }];
  const reader = {
    async findMany(args: { where: unknown; skip: number; take: number }) {
      capturedWhere = args.where;
      capturedSkip = args.skip;
      capturedTake = args.take;
      return records;
    },
    async count() {
      return 23;
    },
  };

  const emptyReader = {
    async findMany() {
      return [];
    },
    async count() {
      return 0;
    },
  };
  assert.deepEqual(await queryAiDataPage(emptyReader, { page: 1, limit: 20 }), {
    items: [],
    pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
  });

  const result = await queryAiDataPage(reader, {
    status: AiDataStatus.PENDING,
    page: 2,
    limit: 2,
  });
  assert.deepEqual(result, {
    items: records,
    pagination: { page: 2, limit: 2, total: 23, totalPages: 12 },
  });
  assert.deepEqual(capturedWhere, { status: AiDataStatus.PENDING });
  assert.equal(capturedSkip, 2);
  assert.equal(capturedTake, 2);

  const failure = new Error('simulated database query failure');
  await assert.rejects(
    queryAiDataPage({
      async findMany() {
        throw failure;
      },
      async count() {
        return 0;
      },
    }, { page: 1, limit: 20 }),
    (error) => error === failure,
  );

  console.log('Admin AI data query cases passed: empty, successful filtered page, and database failure propagation.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
