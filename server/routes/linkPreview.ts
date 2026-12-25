import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { getCurrentUser } from '../auth/session.js';
import type { AppDatabase } from '../db/index.js';
import type { ServerConfig } from '../env.js';
import { extractImageDimensions, validateRasterImageBuffer } from '../security/magicBytes.js';
import { assertSafeRemoteUrl, UnsafeUrlError } from '../security/ssrf.js';
import { canEditRole, getBoardRole } from '../services/boardService.js';
import { savePrivateAsset } from './assets.js';
import type { LinkPreviewFailure } from '../../shared/types.js';

const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 6500;

async function fetchRemoteImageSafe(
  rawUrl: string,
  maxBytes: number,
): Promise<
  | { ok: true; url: string; buffer: Buffer; mime: string; ext: string; width?: number; height?: number }
  | LinkPreviewFailure
> {
  let currentUrl: string = rawUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let parsed: URL;
    try {
      parsed = await assertSafeRemoteUrl(currentUrl);
    } catch (err) {
      if (err instanceof UnsafeUrlError) {
        return { ok: false, code: err.code, message: err.message };
      }
      return {
        ok: false,
        code: 'UNREACHABLE',
        message: 'Could not resolve that domain. Check the URL and try again.',
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    let response: Response;
    try {
      response = await fetch(parsed.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Accept: 'image/webp,image/png,image/jpeg,image/gif,*/*;q=0.5',
          'User-Agent': 'VisionBoardLinkPreview/1.0',
        },
      });
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof Error && err.name === 'AbortError') {
        return {
          ok: false,
          code: 'TIMEOUT',
          message: 'That image link took too long to respond. Try another link or upload the file directly.',
        };
      }
      return {
        ok: false,
        code: 'UNREACHABLE',
        message: 'We could not reach that website to load the image.',
      };
    }

    try {
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        await response.body?.cancel().catch(() => {});
        if (!location) {
          return { ok: false, code: 'UNREACHABLE', message: 'The link redirected without a valid target.' };
        }
        currentUrl = new URL(location, parsed).toString();
        continue;
      }

      if (response.status === 401 || response.status === 403) {
        await response.body?.cancel().catch(() => {});
        return {
          ok: false,
          code: 'HOTLINK_FORBIDDEN',
          message: 'That website blocks external embedding or previewing of this image. Save it and upload it directly instead.',
        };
      }

      if (!response.ok) {
        await response.body?.cancel().catch(() => {});
        return {
          ok: false,
          code: 'UNREACHABLE',
          message: `The link returned an error (${response.status}). Check that the image URL is public and still exists.`,
        };
      }

      const contentLength = Number(response.headers.get('content-length') ?? 0);
      if (contentLength > maxBytes) {
        await response.body?.cancel().catch(() => {});
        return {
          ok: false,
          code: 'TOO_LARGE',
          message: 'That image exceeds the 10 MB limit. Try a smaller image.',
        };
      }

      // Stream with byte cap so huge bodies can't exhaust memory
      const reader = response.body?.getReader();
      if (!reader) {
        return { ok: false, code: 'UNREACHABLE', message: 'The image response was empty.' };
      }

      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          return {
            ok: false,
            code: 'TOO_LARGE',
            message: 'That image exceeds the 10 MB limit. Try a smaller image.',
          };
        }
        chunks.push(value);
      }

      const buffer = Buffer.concat(chunks);
      const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
      if (contentType && contentType.startsWith('text/html')) {
        return {
          ok: false,
          code: 'NOT_AN_IMAGE',
          message: 'That link points to a web page instead of a direct image file (right-click the image and copy its image address).',
        };
      }

      const detected = await validateRasterImageBuffer(buffer);
      if (!detected) {
        return {
          ok: false,
          code: contentType.includes('svg') ? 'UNSUPPORTED_FORMAT' : 'NOT_AN_IMAGE',
          message: contentType.includes('svg')
            ? 'SVG links cannot be embedded for security. Please use a JPG, PNG, WebP, or GIF image.'
            : 'That link did not return a valid JPG, PNG, WebP, or GIF image.',
        };
      }

      const dims = extractImageDimensions(buffer, detected.mime);
      return {
        ok: true,
        url: parsed.toString(),
        buffer,
        mime: detected.mime,
        ext: detected.ext,
        width: dims?.width,
        height: dims?.height,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    ok: false,
    code: 'UNREACHABLE',
    message: 'That image link redirected too many times.',
  };
}

export function registerLinkPreviewRoutes(
  app: FastifyInstance,
  db: AppDatabase,
  config: ServerConfig,
): void {
  app.post(
    '/api/link-preview',
    { config: { rateLimit: { max: 25, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const parsed = z.object({ url: z.string().min(1).max(2048) }).safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({
          ok: false,
          code: 'INVALID_URL',
          message: 'Please paste an image URL starting with https://.',
        });
      }

      const result = await fetchRemoteImageSafe(parsed.data.url, config.maxUploadBytes);
      if (!result.ok) {
        return reply.status(422).send(result);
      }

      return {
        ok: true,
        url: result.url,
        mimeType: result.mime,
        byteSize: result.buffer.length,
        dataUrl: `data:${result.mime};base64,${result.buffer.toString('base64')}`,
        width: result.width,
        height: result.height,
      };
    },
  );

  // Import & cache a validated linked image into the owner's private board storage
  app.post<{ Params: { boardId: string } }>(
    '/api/boards/:boardId/assets/from-url',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const user = getCurrentUser(db, config, req);
      if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });
      const role = getBoardRole(db, req.params.boardId, user.id);
      if (!role) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });
      if (!canEditRole(role)) {
        return reply.status(403).send({ code: 'FORBIDDEN', message: 'Viewers cannot add images to this board.' });
      }

      const parsed = z.object({ url: z.string().min(1).max(2048) }).safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({
          ok: false,
          code: 'INVALID_URL',
          message: 'Please paste a valid image URL.',
        });
      }

      const result = await fetchRemoteImageSafe(parsed.data.url, config.maxUploadBytes);
      if (!result.ok) {
        return reply.status(422).send(result);
      }

      const saved = savePrivateAsset(db, config, {
        ownerId: user.id,
        boardId: req.params.boardId,
        buffer: result.buffer,
        mime: result.mime,
        ext: result.ext,
        sourceType: 'linked_cached',
        originalUrl: result.url,
      });

      return reply.status(201).send(saved);
    },
  );
}
