import { AiDataStatus, Prisma } from '@prisma/client';

interface AiDataPageReader {
  findMany: (args: {
    where: Prisma.AiCollectedDataWhereInput;
    skip: number;
    take: number;
    orderBy: Prisma.AiCollectedDataOrderByWithRelationInput;
  }) => Promise<unknown[]>;
  count: (args: { where: Prisma.AiCollectedDataWhereInput }) => Promise<number>;
}

interface AiDataPageOptions {
  status?: AiDataStatus;
  page: number;
  limit: number;
}

export async function queryAiDataPage(
  reader: AiDataPageReader,
  { status, page, limit }: AiDataPageOptions,
) {
  const where: Prisma.AiCollectedDataWhereInput = status ? { status } : {};
  const [items, total] = await Promise.all([
    reader.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { collectedAt: 'desc' },
    }),
    reader.count({ where }),
  ]);

  return {
    items,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}
