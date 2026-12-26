import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createServer } from './mcp-server.js';

const profiles = process.argv.slice(2).filter(arg => arg.startsWith('--profile='));
if (profiles.length > 1 || process.argv.includes('--profile')) throw Error('Use one --profile=full or --profile=measured.');
const profile = profiles[0]?.slice('--profile='.length) ?? process.env.BAZIS_MCP_PROFILE ?? 'full';
await serveStdio(() => createServer(undefined, profile));
