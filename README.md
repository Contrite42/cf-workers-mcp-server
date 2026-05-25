# Cloudflare Workers MCP Server

Drive Cloudflare Workers, Pages, and KV from Claude Desktop, Cursor, Cline, or any MCP-compatible client. Nine tools for the daily Workers operator workflow: list and inspect Workers, view routes, manage Pages projects + deployments, read/write KV, and pull 24-hour request metrics.

Built for developers running production stuff on Workers who want a conversational interface to their infra.

## What you get

- 9 production-ready MCP tools
- Single-file TypeScript source (`src/index.ts`) you can fork, audit, or extend
- Install snippets for Claude Desktop, Cursor, and Cline
- MIT licensed - use commercially, no attribution required

## Tools

| Tool | Purpose |
|---|---|
| `list_workers` | All Worker scripts on the account |
| `get_worker` | Metadata + bindings for one Worker |
| `list_routes` | URL pattern routes on a zone |
| `list_pages_projects` | All Pages projects with custom domains |
| `list_pages_deployments` | Recent deployments with build status |
| `list_kv_namespaces` | All KV namespaces |
| `kv_get` | Read one key |
| `kv_put` | Write one key (optional TTL) |
| `worker_requests_24h` | Aggregate requests + errors via GraphQL Analytics |

## Install

### 1. Build

```bash
npm install
npm run build
```

### 2. Cloudflare credentials

Get a token at `https://dash.cloudflare.com/profile/api-tokens`. Use a custom token with:
- `Account → Workers Scripts → Edit`
- `Account → Cloudflare Pages → Edit`
- `Account → Workers KV Storage → Edit`
- `Account → Account Analytics → Read`

Your account ID is in the URL of any zone or account page in the dashboard.

### 3. Wire it in

```json
{
  "mcpServers": {
    "cloudflare": {
      "command": "node",
      "args": ["/absolute/path/to/cf-workers-mcp-server/build/index.js"],
      "env": {
        "CF_API_TOKEN": "your_token",
        "CF_ACCOUNT_ID": "your_account_id"
      }
    }
  }
}
```

(Claude Desktop config: `~/Library/Application Support/Claude/claude_desktop_config.json` or `%APPDATA%\Claude\claude_desktop_config.json`. Cursor: `~/.cursor/mcp.json`.)

## Usage examples

> "List my Workers, then show me the one that handles api.mydomain.com."
> Chains `list_workers` -> `get_worker`.

> "How many requests did 'auth-worker' get in the last 24h?"
> Calls `worker_requests_24h`.

> "Set the KV key 'flags:new-pricing' to 'true' in the 'app-config' namespace with a 1-hour TTL."
> Chains `list_kv_namespaces` -> `kv_put`.

> "Show me the last 5 Pages deployments for the marketing project. Which failed?"
> Calls `list_pages_deployments`.

## License

MIT. Modify, redistribute, resell as part of a bigger product, no attribution required.
