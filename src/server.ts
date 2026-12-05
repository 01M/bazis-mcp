import { McpServer, type CallToolResult, type ServerContext } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { z } from 'zod';
import { BridgeError, createBridgeClient } from './bridge-client.js';

const empty = z.strictObject({});
const page = z.strictObject({
  offset: z.number().int().min(0).max(100000).optional(),
  limit: z.number().int().min(1).max(100).optional()
});
const object = z.strictObject({ uid: z.string().regex(/^-?\d{1,20}$/) });
const callBridge = createBridgeClient();

function createServer() {
  const server = new McpServer({ name: 'bazis-mcp', version: '0.1.0' });

  function register(
    name: string, method: string, description: string, inputSchema: typeof empty | typeof page | typeof object
  ) {
    server.registerTool(name, {
      description, inputSchema,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false }
    }, async (args: object, context: ServerContext): Promise<CallToolResult> => {
      try {
        const result = await callBridge(method, args, context.mcpReq.signal);
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        const detail = error instanceof BridgeError
          ? { code: error.code, message: error.message }
          : { code: 'INTERNAL_ERROR', message: 'Unexpected bridge client error.' };
        return { isError: true, content: [{ type: 'text', text: JSON.stringify(detail) }] };
      }
    });
  }

  register('bazis_ping', 'ping', 'Check whether the authenticated local BAZIS bridge is ready.', empty);
  register('bazis_get_environment', 'environment', 'Read native runtime, Script API and bridge protocol versions.', empty);
  register('bazis_get_model_info', 'model', 'Get the active model basename and top-level object count.', empty);
  register('bazis_get_model_tree', 'tree', 'Read a page of the active model tree in depth-first order with parent UIDs. Keep the document fixed across pages.', page);
  register('bazis_get_object', 'object', 'Read metadata by UID from the current model. Use UIDs from a fresh tree or panel page.', object);
  register('bazis_list_panels', 'panels', 'Read a page of native panels with dimensions, material and feature counts.', page);
  return server;
}

await serveStdio(createServer);
