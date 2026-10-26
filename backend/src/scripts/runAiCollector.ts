import { prisma } from '../config/database';
import { aiCollectorService } from '../ai_collector/service';
import { CollectorName } from '../ai_collector/types';

function parseSource(value: string | undefined): CollectorName | 'all' {
  return ['mock', 'website', 'facebook', 'threads', 'all'].includes(value || '')
    ? value as CollectorName | 'all'
    : 'mock';
}

async function main() {
  const result = await aiCollectorService.run(parseSource(process.argv[2]));
  console.log(JSON.stringify(result.stats, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
