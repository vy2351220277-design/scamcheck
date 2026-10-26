import { CollectedItem, CollectorAdapter } from '../types';

export class ThreadsAdapter implements CollectorAdapter {
  name = 'threads' as const;

  async collect(): Promise<CollectedItem[]> {
    return [];
  }
}
