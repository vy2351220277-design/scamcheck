import { CollectedItem, CollectorAdapter } from '../types';

export class FacebookAdapter implements CollectorAdapter {
  name = 'facebook' as const;

  async collect(): Promise<CollectedItem[]> {
    return [];
  }
}
