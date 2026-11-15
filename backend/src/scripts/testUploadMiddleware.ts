import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { env } from '../config/env';
import { errorHandler } from '../middleware/errorHandler';
import { detectImageType, upload } from '../middleware/upload';

const imageFixtures = [
  { mimeType: 'image/jpeg', extension: '.jpg', buffer: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) },
  { mimeType: 'image/png', extension: '.png', buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) },
  { mimeType: 'image/gif', extension: '.gif', buffer: Buffer.from('GIF89a') },
  { mimeType: 'image/webp', extension: '.webp', buffer: Buffer.from('RIFF0000WEBP') },
] as const;

function listen(app: express.Express): Promise<{ server: Server; url: string }> {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const address = server.address() as AddressInfo;
      resolve({ server, url: `http://127.0.0.1:${address.port}/upload` });
    });
    server.once('error', reject);
  });
}

function close(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
}

async function postFile(url: string, buffer: Buffer, mimeType: string, fieldName = 'image') {
  const form = new FormData();
  form.append(fieldName, new Blob([buffer], { type: mimeType }), 'upload');
  return fetch(url, { method: 'POST', body: form });
}

async function main(): Promise<void> {
  assert.equal(env.maxFileSize, 5 * 1024 * 1024, 'upload limit must remain 5 MiB');

  const app = express();
  app.post('/upload', upload.single('image'), (req, res) => {
    if (!req.file) {
      res.status(400).json({ success: false });
      return;
    }

    const detectedType = detectImageType(req.file.buffer);
    if (!detectedType) {
      res.status(400).json({ success: false });
      return;
    }

    res.json({
      success: true,
      mimeType: detectedType.mimeType,
      extension: detectedType.extension,
      size: req.file.size,
    });
  });
  app.use(errorHandler);

  const { server, url } = await listen(app);
  try {
    for (const fixture of imageFixtures) {
      const response = await postFile(url, fixture.buffer, fixture.mimeType);
      assert.equal(response.status, 200, `${fixture.mimeType} should be accepted`);
      const body = await response.json() as { success: boolean; mimeType: string; extension: string };
      assert.equal(body.success, true);
      assert.equal(body.mimeType, fixture.mimeType);
      assert.equal(body.extension, fixture.extension);
      assert.equal(detectImageType(fixture.buffer)?.extension, fixture.extension);
    }

    const invalidSignature = await postFile(url, Buffer.from('not an image'), 'image/png');
    assert.equal(invalidSignature.status, 400, 'image MIME type must not bypass signature validation');

    const unsupportedMime = await postFile(url, Buffer.from('not an image'), 'application/octet-stream');
    assert.equal(unsupportedMime.status, 400, 'unsupported MIME types must be rejected');

    const unexpectedField = await postFile(url, imageFixtures[0].buffer, 'image/jpeg', 'unexpected');
    assert.equal(unexpectedField.status, 400, 'unexpected upload fields must be rejected');

    const oversizedFile = await postFile(
      url,
      Buffer.alloc(env.maxFileSize + 1),
      'image/jpeg',
    );
    assert.equal(oversizedFile.status, 413, 'files larger than 5 MiB must be rejected');
    const oversizedBody = await oversizedFile.json() as { message?: string };
    assert.equal(oversizedBody.message, 'File vượt quá kích thước cho phép');
  } finally {
    await close(server);
  }

  console.log('Upload middleware checks passed: image signatures, MIME filtering, unexpected fields, and 5 MiB limit.');
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
