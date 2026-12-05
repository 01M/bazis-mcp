import { McpServer, type CallToolResult, type ServerContext } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { BridgeError, createBridgeClient } from './bridge-client.js';

const empty = z.strictObject({});
const modelContext = z.string().regex(/^[0-9a-f]{64}$/);
const page = z.strictObject({
  modelContext,
  offset: z.number().int().min(0).max(100000).optional(),
  limit: z.number().int().min(1).max(100).optional()
});
const object = z.strictObject({ modelContext, uid: z.string().regex(/^-?\d{1,20}$/) });
export function createServer(callBridge = createBridgeClient()) {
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
  register('bazis_get_model_info', 'model', 'Get the script-owning model basename, top-level object count and opaque modelContext. Not necessarily the visible GUI tab. Verify the intended document before inspection; stop and restart the bridge to change documents.', empty);
  register('bazis_get_model_tree', 'tree', 'Read a page of the script-owning model tree in depth-first order with parent UIDs. Pass the modelContext from model info on every request. Restart inspection on MODEL_CONTEXT_CHANGED.', page);
  register('bazis_get_object', 'object', 'Read metadata by UID from the script-owning model. geometrySemantics describes native coordinate frames; readIssues lists unavailable fields as null, never zero. Pass the same modelContext and a UID from a fresh tree or panel page.', object);
  register('bazis_list_panels', 'panels', 'Read a page of native panels in the script-owning document with dimensions, material and feature counts. Check geometrySemantics and readIssues before interpreting any geometry. Pass modelContext from model info.', page);
  return server;
}

