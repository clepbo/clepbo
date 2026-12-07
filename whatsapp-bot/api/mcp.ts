// claude.ai custom connector endpoint: https://<bot>/mcp/<MCP_KEY>
import { timingSafeEqual } from "node:crypto";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { config } from "../lib/config.js";
import { createMcpServer } from "../lib/mcp.js";

function authorized(request: Request): boolean {
  const url = new URL(request.url);
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  // The key arrives as /mcp/<key> (rewritten to ?key=), or as a Bearer token.
  const fromPath = /\/mcp\/([^/?#]+)/.exec(url.pathname)?.[1];
  const given = url.searchParams.get("key") || fromPath || bearer || "";
  const expected = config.mcpKey;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function handle(request: Request): Promise<Response> {
  if (!authorized(request)) return new Response("Not found", { status: 404 });
  // Stateless: a fresh server and transport for every request suits serverless functions.
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  const server = createMcpServer();
  await server.connect(transport);
  return transport.handleRequest(request);
}

export const GET = handle;
export const POST = handle;
export const DELETE = handle;
