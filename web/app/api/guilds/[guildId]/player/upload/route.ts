import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Everything about one connection stays with it; the rest goes on to the bot as it came.
const OWN_TO_A_CONNECTION = new Set([
  'connection', 'expect', 'host', 'keep-alive', 'proxy-authenticate', 'proxy-authorization',
  'te', 'trailer', 'transfer-encoding', 'upgrade',
]);

function passedOn(headers: Iterable<[string, string]>) {
  return Object.fromEntries([...headers].filter(([name]) => !OWN_TO_A_CONNECTION.has(name.toLowerCase())));
}

/**
 * Hands an audio file to the bot piece by piece. The rewrite that carries every other call
 * keeps the whole body in memory first, which a 256 MB song is too big for.
 */
export async function POST(request: Request, { params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = await params;
  const { search } = new URL(request.url);
  const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
  const target = new URL(`/api/guilds/${encodeURIComponent(guildId)}/player/upload${search}`, api);

  try {
    const answer = await new Promise<IncomingMessage>((resolve, reject) => {
      const send = target.protocol === 'https:' ? httpsRequest : httpRequest;
      const outgoing = send(target, { method: 'POST', headers: passedOn(request.headers), signal: request.signal }, resolve);
      outgoing.on('error', reject);
      if (!request.body) {
        outgoing.end();
        return;
      }
      const file = Readable.fromWeb(request.body as unknown as NodeReadableStream<Uint8Array>);
      file.on('error', (error) => outgoing.destroy(error));
      // The bot may answer before the file is through, for one it does not take.
      outgoing.on('close', () => file.destroy());
      file.pipe(outgoing);
    });
    const chunks: Buffer[] = [];
    for await (const chunk of answer) chunks.push(chunk as Buffer);
    return new Response(Buffer.concat(chunks), {
      status: answer.statusCode || 502,
      headers: { 'Content-Type': answer.headers['content-type'] || 'application/json', 'Cache-Control': 'no-store' },
    });
  } catch {
    return Response.json({ error: 'The upload did not reach Bread. Try again in a moment.' }, { status: 502 });
  }
}
