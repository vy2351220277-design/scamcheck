import { SourceType } from '@prisma/client';
import { CollectedItem, CollectorAdapter } from '../types';

export class MockAdapter implements CollectorAdapter {
  name = 'mock' as const;

  async collect(): Promise<CollectedItem[]> {
    const collectedAt = new Date();
    return [
      {
        id: 'mock-1',
        content: 'Canh bao so 0901234567 gia danh nhan vien ngan hang.',
        source: 'Mock Source',
        sourceType: SourceType.OTHER,
        sourceUrl: 'mock://ai-collector/1',
        collectedAt,
      },
      {
        id: 'mock-2',
        content: 'Email scam@example.com gui link gia mao.',
        source: 'Mock Source',
        sourceType: SourceType.OTHER,
        sourceUrl: 'mock://ai-collector/2',
        collectedAt,
      },
      {
        id: 'mock-3',
        content: 'STK 123456789 duoc nhieu nguoi canh bao.',
        source: 'Mock Source',
        sourceType: SourceType.OTHER,
        sourceUrl: 'mock://ai-collector/3',
        collectedAt,
      },
      {
        id: 'mock-4',
        content: 'I changed my phone number to 0901234567.',
        source: 'Mock Source',
        sourceType: SourceType.OTHER,
        sourceUrl: 'mock://ai-collector/4',
        collectedAt,
      },
    ];
  }
}
