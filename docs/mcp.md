# Wiretext MCP Server

An [MCP](https://modelcontextprotocol.io) server that lets AI assistants draw wireframes and read back your edits. It is part of the web app, so there is nothing to install and no login:

```text
https://wiretext.app/mcp
```

## Connect

### Claude (web and desktop)

Open [Connectors](https://claude.ai/customize/connectors), choose **Add custom connector**, and paste the address.

### ChatGPT

On the Plugins page, choose **Add custom MCP server**, and paste the address with no authentication. Your plan or workspace settings may not allow custom servers.

### Claude Code

```bash
claude mcp add --transport http wiretext https://wiretext.app/mcp
```

### Cursor

Add to `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "wiretext": {
      "url": "https://wiretext.app/mcp"
    }
  }
}
```

### Codex

Add to `~/.codex/config.toml`:

```toml
[mcp_servers.wiretext]
url = "https://wiretext.app/mcp"
```

## Tools

### `create_wireframe`

Saves a wireframe and returns a short link like `https://wiretext.app/w/abc12345` that opens in the editor. The link is permanent, and anyone who has it can open it.

### `render_wireframe`

Returns a wireframe as text, for checking a layout before making a link. Nothing is stored.

### `read_wireframe`

Takes a Wiretext link and returns the drawing as text, plus its layers and objects as JSON.

A link never changes once it is made. To show your assistant an edit, press **Share** in the editor and give it the new link.

## Limits

The hosted server allows each IP address 120 requests a minute, of which 20 can create links. A wireframe can have up to 500 objects, and a drawing can cover up to 100,000 cells.

## Self-hosting

A deployment of `apps/app` serves the same endpoint at its own `/mcp`. Creating and reading short links there needs the Upstash credentials described in the [README](../README.md#hosted-vs-self-hosted). Without them there is also no rate limit.

## Object Types

Every object has a top-level `type`: one of `box`, `text`, `line`, `arrow`, `connector`, or `component`. A `connector` links two objects by id (`from`/`to`); a `component` selects a UI element via `componentType` (see the table below).

**Primitives:** `box`, `text`, `line`, `arrow`, `connector`

**Components** (`type: "component"` with a `componentType`):

| Type         | Description             | Key Props                       |
| ------------ | ----------------------- | ------------------------------- |
| `button`     | Clickable button        | `label`, `icon`, `align`        |
| `input`      | Text input field        | `label`, `icon`                 |
| `select`     | Dropdown select         | `label`                         |
| `checkbox`   | Checkbox with label     | `label`, `checked`              |
| `radio`      | Radio button with label | `label`, `checked`              |
| `toggle`     | On/off switch           | `label`, `checked`              |
| `table`      | Data table              | `columns`, `rows`, `filterable` |
| `modal`      | Modal dialog            | `label`                         |
| `browser`    | Browser window          | `label` (URL)                   |
| `card`       | Content card            | `label` (title)                 |
| `navbar`     | Navigation bar          | `navItems`                      |
| `tabs`       | Tab bar                 | `tabs`                          |
| `progress`   | Progress bar            | `progress` (0-100)              |
| `icon`       | Single icon character   | `icon`                          |
| `image`      | Image placeholder       | `label`, `icon`                 |
| `alert`      | Alert banner            | `label`, `alertType`            |
| `avatar`     | User avatar             | `label` (initials), `icon`      |
| `divider`    | Horizontal rule         | `label`                         |
| `breadcrumb` | Breadcrumb nav          | `items`, `separator`            |
| `list`       | Bulleted/numbered list  | `items`, `listStyle`            |
| `stepper`    | Step indicator          | `items`, `activeStep`           |
| `rating`     | Dot rating              | `value`, `maxValue`             |
| `skeleton`   | Loading placeholder     | width, height                   |

## Example

```json
[
  {
    "type": "component",
    "componentType": "navbar",
    "position": { "col": 0, "row": 0 },
    "width": 50,
    "navItems": ["Home", "Products", "About"]
  },
  {
    "type": "component",
    "componentType": "breadcrumb",
    "position": { "col": 2, "row": 4 },
    "items": ["Home", "Products", "Laptops"]
  },
  {
    "type": "component",
    "componentType": "card",
    "position": { "col": 2, "row": 6 },
    "width": 22,
    "height": 10,
    "label": "MacBook Pro"
  },
  {
    "type": "component",
    "componentType": "rating",
    "position": { "col": 4, "row": 13 },
    "value": 4,
    "maxValue": 5
  }
]
```
