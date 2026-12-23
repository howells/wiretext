# Wiretext

Wiretext is a Unicode wireframe design tool for generating editable layouts as plain text. It turns structured JSON into ASCII/Unicode layouts that can be rendered in a terminal, opened in the web editor, or created through an MCP server.

![Wiretext demo](./wiretext-demo.gif)

The public value is the reusable tooling:

- `https://wiretext.app/mcp` — MCP server that lets AI assistants draw wireframes and read back your edits
- `wiretext` — CLI for rendering, creating, and sharing wireframes, run from this repo
- `@wiretext/engine` — layout, composition, validation, sharing, and rendering engine
- `@wiretext/schemas` — Zod schemas for tool and document contracts

![SaaS analytics dashboard built in the Wiretext editor](./screenshots/01-saas-analytics-dashboard.png)

![Kanban board built in the Wiretext editor](./screenshots/04-kanban-board.png)

## MCP

Add this address to your AI assistant. There is nothing to install and no login:

```text
https://wiretext.app/mcp
```

For Claude Code:

```bash
claude mcp add --transport http wiretext https://wiretext.app/mcp
```

See [`docs/mcp.md`](./docs/mcp.md) for Claude, ChatGPT, Cursor and Codex, and for what each tool does.

## CLI

The CLI is not published to npm. Build it from a clone of this repo:

```bash
pnpm install
pnpm --filter wiretext build
alias wiretext="node $PWD/apps/cli/dist/index.js"
```

Render a wireframe from JSON:

```bash
echo '{ "objects": [{ "type": "box", "label": "Hello", "width": 20, "height": 5 }] }' | wiretext render
```

Create an editable Wiretext URL:

```bash
wiretext create layout.json
```

Create a permanent short URL:

```bash
wiretext share layout.json --dry-run
wiretext share layout.json
```

Use `--dry-run` before `share`; sharing creates a permanent URL through the hosted Wiretext API.

## Agent Workflow

Wiretext is designed for coding agents and design agents:

- `wiretext schema` prints the runtime JSON Schema.
- `wiretext context` prints the layout guide agents should read before generating wireframes.
- Non-TTY output defaults to structured JSON.
- Mutating share operations support `--dry-run`.
- Input is validated with Zod before rendering or sharing.

## Hosted vs self-hosted

Drawing in the editor and most CLI commands need no server. Short links and the MCP server use a hosted service.

**Fully offline (no network, no keys):**

- `wiretext render` — renders ASCII/Unicode to stdout
- `wiretext create` — encodes the document into a fragment URL (`https://wiretext.app/#…`); the payload lives in the URL hash, so nothing is uploaded
- `wiretext share --dry-run` — validates and reports encoded size without posting
- `wiretext schema` and `wiretext context`

**Hits the hosted API:**

- `wiretext share` (without `--dry-run`) sends a `POST` to `https://wiretext.app/api/share` and returns a short `/w/:id` URL. Point it at your own deployment with `--base-url`.
- The MCP server draws on the server. `render_wireframe` stores nothing; `create_wireframe` stores the wireframe and returns a short `/w/:id` URL. Your own deployment serves the same tools at its own `/mcp`.

**Self-hosting short links** needs an Upstash Redis instance:

- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`

Without these, `/api/share` responds `503` and short links are unavailable, including through MCP — but the editor itself, the MCP `render_wireframe` tool, `wiretext create`, and hash-URL (`#…`) sharing keep working, because the document is carried in the URL rather than stored server-side.

`NEXT_PUBLIC_POSTHOG_KEY` is optional. Analytics is a no-op when it is unset, so a keyless clone still gets the full editor with hash-URL sharing.

See `apps/app/.env.example` for the annotated variable list.

## Workspace

```text
apps/
  app/      Hosted web editor and MCP server
  cli/      `wiretext` CLI, run from this repo
packages/
  engine/   Layout and rendering engine
  schemas/  Shared Zod schemas
```

## Development

Requires Node 24.15+ and pnpm 11 (enable it once with `corepack enable`).

```bash
pnpm install
pnpm dev      # runs the web editor
pnpm check    # lint + typecheck + test
```

Individual tasks are also available: `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`.

## Contributing

PRs welcome. Run `pnpm check` before opening one. Contributions are accepted under the MIT license.

## License

MIT
