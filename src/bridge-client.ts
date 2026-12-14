import { readFile } from 'node:fs/promises';
import { Agent, request, type IncomingMessage } from 'node:http';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';
import { validResult } from './response-contract.js';

const version = 3;
const responseLimit = 1024 * 1024;
const loopbackAgent = new Agent({ keepAlive: false });
const success = z.strictObject({ version: z.literal(version), ok: z.literal(true), result: z.record(z.string(), z.unknown()) });
const failure = z.strictObject({
  version: z.literal(version), ok: z.literal(false),
  error: z.strictObject({ code: z.string().regex(/^[A-Z_]{1,48}$/), message: z.string().max(256) })
});

export class BridgeError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

async function token() {
  const value = await readFile(join(homedir(), '.bazis-mcp-token'), 'utf8').catch(() => '');
  if (!/^[0-9a-f]{64}$/.test(value.trim())) {
    throw new BridgeError('TOKEN_CONFIG', 'Create a valid bridge token file in your user profile.');
  }
  return value.trim();
}

function post(body: string, secret: string, signal: AbortSignal, port: number): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const req = request({
      host: '127.0.0.1', port, path: '/rpc', method: 'POST',
      agent: loopbackAgent, signal,
      headers: {
        authorization: 'Bearer ' + secret, 'content-type': 'application/json',
        'content-length': Buffer.byteLength(body)
      }
    }, resolve);
    req.once('error', reject);
    req.end(body);
  });
}

async function readJson(response: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of response as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > responseLimit) {
      response.destroy();
      throw new BridgeError('INVALID_RESPONSE', 'Bridge response exceeded 1 MiB.');
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  } catch {
    throw new BridgeError('INVALID_RESPONSE', 'Bridge returned malformed JSON.');
  }
}

export function createBridgeClient(readToken = token, timeoutMs = 5000, port = 18765) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new RangeError('Invalid loopback port.');
  return async (method: string, params: object, cancellation?: AbortSignal) => {
    const secret = await readToken();
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = cancellation ? AbortSignal.any([timeout, cancellation]) : timeout;
    try {
      const response = await post(JSON.stringify({ version, method, params }), secret, signal, port);
      if (response.statusCode === 401) {
        response.destroy();
        throw new BridgeError('UNAUTHORIZED', 'Bridge rejected the local token. Check both processes use the same token.');
      }
      if (!response.headers['content-type']?.match(/^application\/json(?:\s*;|$)/i)) {
        response.destroy();
        throw new BridgeError('INVALID_RESPONSE', 'Bridge response was not JSON.');
      }
      const payload = await readJson(response);
      if (payload && typeof payload === 'object' && 'version' in payload && payload.version !== version) {
        throw new BridgeError('PROTOCOL_MISMATCH', 'The running bridge uses a different protocol version.');
      }
      if (response.statusCode !== 200) {
        const parsed = failure.safeParse(payload);
        if (parsed.success) throw new BridgeError(parsed.data.error.code, parsed.data.error.message);
      } else {
        const parsed = success.safeParse(payload);
        if (parsed.success) {
          if (!validResult(method, params, parsed.data.result)) {
            throw new BridgeError('INVALID_RESPONSE', 'Bridge result violates the operation contract.');
          }
          return parsed.data.result;
        }
      }
      throw new BridgeError('INVALID_RESPONSE', 'Invalid bridge response envelope.');
    } catch (error) {
      if ((method === 'saveLabModel' || method === 'savePreparedCabinet') && (!(error instanceof BridgeError) ||
          !['SAVE_NOT_AUTHORIZED', 'MODEL_CONTEXT_CHANGED', 'INVALID_REQUEST',
            'UNAUTHORIZED', 'SAVE_OUTCOME_UNKNOWN'].includes(error.code))) {
        throw new BridgeError('SAVE_OUTCOME_UNKNOWN', 'Save outcome not confirmed. Inspect laboratory output; do not retry.');
      }
      if ((method === 'createPanelInBlock' || method === 'buildPreparedCabinet') && (!(error instanceof BridgeError) ||
          !['WRITE_NOT_AUTHORIZED', 'WRITE_ROLLED_BACK', 'MODEL_CONTEXT_CHANGED',
            'INVALID_REQUEST', 'UNAUTHORIZED', 'WRITE_OUTCOME_UNKNOWN'].includes(error.code))) {
        throw new BridgeError('WRITE_OUTCOME_UNKNOWN',
          'Write outcome not confirmed. Inspect the scratch model; do not retry.');
      }
      if((method==='submitProduct'||method==='submitProject')&&(!(error instanceof BridgeError)||
          !['WORKER_NOT_AUTHORIZED','INVALID_REQUEST','INVALID_PRODUCT_WIDTH','INVALID_PRODUCT_DEPTH','INVALID_PRODUCT_GEOMETRY','JOB_ID_CONFLICT',
            'WORKER_NOT_IDLE','JOB_LIMIT','UNAUTHORIZED','JOB_OUTCOME_UNKNOWN'].includes(error.code))){
        throw new BridgeError('JOB_OUTCOME_UNKNOWN','Query the original job ID; do not submit a replacement.');
      }
      if (error instanceof BridgeError) throw error;
      if (timeout.aborted) throw new BridgeError('TIMEOUT', 'Bridge request deadline exceeded.');
      if (cancellation?.aborted) throw new BridgeError('CANCELLED', 'MCP request cancelled.');
      throw new BridgeError('BRIDGE_UNAVAILABLE', 'Cannot reach the BAZIS bridge. Check that the script is running.');
    }
  };
}
