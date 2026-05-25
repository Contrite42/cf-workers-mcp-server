#!/usr/bin/env node
/**
 * Cloudflare Workers MCP Server
 *
 * Manage Workers, Pages, KV, and metrics from any MCP client.
 *
 * Requires CF_API_TOKEN (with Workers Scripts:Edit + Pages:Edit + KV:Edit
 * + Analytics:Read) and CF_ACCOUNT_ID.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const TOKEN = process.env.CF_API_TOKEN ?? process.env.CLOUDFLARE_API_TOKEN;
const ACCOUNT = process.env.CF_ACCOUNT_ID ?? process.env.CLOUDFLARE_ACCOUNT_ID;
if (!TOKEN || !ACCOUNT) {
  console.error("CF_API_TOKEN and CF_ACCOUNT_ID env vars are required");
  process.exit(1);
}

const BASE = "https://api.cloudflare.com/client/v4";

async function api(path: string, init: { method?: string; body?: unknown } = {}): Promise<unknown> {
  const method = init.method ?? "GET";
  const headers: Record<string, string> = {
    Authorization: `Bearer ${TOKEN}`,
    Accept: "application/json",
  };
  let body: BodyInit | undefined;
  if (init.body !== undefined) {
    body = JSON.stringify(init.body);
    headers["Content-Type"] = "application/json";
  }
  const res = await fetch(`${BASE}${path}`, { method, headers, body });
  const text = await res.text();
  if (!res.ok) throw new Error(`CF ${method} ${path}: ${res.status} ${text.slice(0, 400)}`);
  return JSON.parse(text);
}

const ok = (p: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(p, null, 2) }] });

const server = new McpServer({ name: "cf-workers-mcp-server", version: "0.1.0" });

server.registerTool(
  "list_workers",
  {
    title: "List Worker scripts",
    description: "All Worker scripts on the account.",
    inputSchema: {},
  },
  async () => ok(await api(`/accounts/${ACCOUNT}/workers/scripts`))
);

server.registerTool(
  "get_worker",
  {
    title: "Get Worker detail",
    description: "Metadata + bindings for one Worker script.",
    inputSchema: { name: z.string() },
  },
  async ({ name }) => ok(await api(`/accounts/${ACCOUNT}/workers/scripts/${encodeURIComponent(name)}`))
);

server.registerTool(
  "list_routes",
  {
    title: "List Worker routes on a zone",
    description: "Routes binding URL patterns to Workers in one zone.",
    inputSchema: { zone_id: z.string() },
  },
  async ({ zone_id }) => ok(await api(`/zones/${encodeURIComponent(zone_id)}/workers/routes`))
);

server.registerTool(
  "list_pages_projects",
  {
    title: "List Pages projects",
    description: "All CF Pages projects with their custom domains.",
    inputSchema: {},
  },
  async () => ok(await api(`/accounts/${ACCOUNT}/pages/projects`))
);

server.registerTool(
  "list_pages_deployments",
  {
    title: "List Pages deployments for a project",
    description: "Recent deployments with build status and preview URLs.",
    inputSchema: {
      project_name: z.string(),
      per_page: z.number().int().min(1).max(100).optional(),
    },
  },
  async ({ project_name, per_page }) => {
    const qp = per_page ? `?per_page=${per_page}` : "";
    return ok(await api(`/accounts/${ACCOUNT}/pages/projects/${encodeURIComponent(project_name)}/deployments${qp}`));
  }
);

server.registerTool(
  "list_kv_namespaces",
  {
    title: "List KV namespaces",
    description: "All Workers KV namespaces.",
    inputSchema: {},
  },
  async () => ok(await api(`/accounts/${ACCOUNT}/storage/kv/namespaces`))
);

server.registerTool(
  "kv_get",
  {
    title: "Read a KV key",
    description: "Get the value for one key in a KV namespace.",
    inputSchema: { namespace_id: z.string(), key: z.string() },
  },
  async ({ namespace_id, key }) => {
    const res = await fetch(
      `${BASE}/accounts/${ACCOUNT}/storage/kv/namespaces/${encodeURIComponent(namespace_id)}/values/${encodeURIComponent(key)}`,
      { headers: { Authorization: `Bearer ${TOKEN}` } }
    );
    const text = await res.text();
    if (!res.ok) throw new Error(`KV get: ${res.status} ${text.slice(0, 200)}`);
    return ok({ key, value: text });
  }
);

server.registerTool(
  "kv_put",
  {
    title: "Write a KV key",
    description: "Set the value for one key in a KV namespace. Expiration TTL in seconds optional.",
    inputSchema: {
      namespace_id: z.string(),
      key: z.string(),
      value: z.string(),
      expiration_ttl: z.number().int().min(60).optional(),
    },
  },
  async ({ namespace_id, key, value, expiration_ttl }) => {
    const qp = expiration_ttl ? `?expiration_ttl=${expiration_ttl}` : "";
    const res = await fetch(
      `${BASE}/accounts/${ACCOUNT}/storage/kv/namespaces/${encodeURIComponent(namespace_id)}/values/${encodeURIComponent(key)}${qp}`,
      {
        method: "PUT",
        headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "text/plain" },
        body: value,
      }
    );
    if (!res.ok) throw new Error(`KV put: ${res.status} ${(await res.text()).slice(0, 200)}`);
    return ok({ ok: true, key });
  }
);

server.registerTool(
  "worker_requests_24h",
  {
    title: "Request count for a Worker in last 24h",
    description: "Aggregated request count, error count, and CPU time over the last 24 hours.",
    inputSchema: { script_name: z.string() },
  },
  async ({ script_name }) => {
    const query = `{
      viewer {
        accounts(filter: {accountTag: "${ACCOUNT}"}) {
          workersInvocationsAdaptive(
            filter: {scriptName: "${script_name}", datetime_geq: "${new Date(Date.now() - 86400000).toISOString()}"}
            limit: 10000
          ) {
            sum { requests errors }
          }
        }
      }
    }`;
    const res = await fetch("https://api.cloudflare.com/client/v4/graphql", {
      method: "POST",
      headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query }),
    });
    return ok(await res.json());
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error("cf-workers-mcp-server running on stdio");
