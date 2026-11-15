import fs from 'fs/promises';
import path from 'path';
import type { Buffer } from 'node:buffer';
import { env } from '../config/env';

function storageObjectPath(imagePath: string) {
  const filename = path.posix.basename(imagePath);
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}\.(?:jpe?g|png|gif|webp)$/i.test(filename)) {
    throw new Error('Invalid evidence image path');
  }
  return filename;
}

function storageUrl(operation: 'object' | 'sign', objectPath?: string) {
  const bucket = encodeURIComponent(env.supabaseStorageBucket!);
  const key = objectPath?.split('/').map(encodeURIComponent).join('/');
  const suffix = operation === 'sign' ? `/object/sign/${bucket}/${key}` : `/object/${bucket}${key ? `/${key}` : ''}`;
  return `${env.supabaseUrl!.replace(/\/$/, '')}/storage/v1${suffix}`;
}

function serviceHeaders() {
  return {
    apikey: env.supabaseServiceRoleKey!,
    Authorization: `Bearer ${env.supabaseServiceRoleKey!}`,
  };
}

async function assertStorageResponse(response: Response) {
  if (response.ok) return;
  await response.text().catch(() => '');
  throw new Error(`Evidence storage request failed (${response.status})`);
}

export async function saveEvidenceFile(filename: string, buffer: Buffer, contentType: string) {
  const imagePath = `/uploads/${filename}`;
  if (env.storageDriver === 'local') {
    await fs.mkdir(env.uploadDir, { recursive: true });
    await fs.writeFile(path.join(env.uploadDir, filename), buffer, { flag: 'wx' });
    return imagePath;
  }

  const response = await fetch(storageUrl('object', filename), {
    method: 'POST',
    headers: {
      ...serviceHeaders(),
      'Content-Type': contentType,
      'Cache-Control': '3600',
      'x-upsert': 'false',
    },
    body: new Uint8Array(buffer),
  });
  await assertStorageResponse(response);
  return imagePath;
}

export async function deleteEvidenceFile(imagePath: string) {
  if (env.storageDriver === 'local') {
    await fs.unlink(path.join(env.uploadDir, storageObjectPath(imagePath))).catch(() => undefined);
    return;
  }

  const response = await fetch(storageUrl('object'), {
    method: 'DELETE',
    headers: { ...serviceHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ prefixes: [storageObjectPath(imagePath)] }),
  });
  await assertStorageResponse(response);
}

export async function createEvidenceSignedUrl(imagePath: string) {
  const response = await fetch(storageUrl('sign', storageObjectPath(imagePath)), {
    method: 'POST',
    headers: { ...serviceHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ expiresIn: 3600 }),
  });
  await assertStorageResponse(response);
  const result = await response.json() as { signedURL?: string };
  if (!result.signedURL) throw new Error('Evidence storage did not return a signed URL');
  if (/^https?:\/\//i.test(result.signedURL)) return result.signedURL;
  const signedPath = result.signedURL.startsWith('/storage/v1/')
    ? result.signedURL
    : `/storage/v1${result.signedURL.startsWith('/') ? '' : '/'}${result.signedURL}`;
  return new URL(signedPath, `${env.supabaseUrl!.replace(/\/$/, '')}/`).toString();
}
