# design-system

Desgn.md is a CLI tool that automatically generates a comprehensive Design System Markdown file from any given website URL using Puppeteer.

## Usage

```bash
npm install
npm run dev -- https://example.com
```

The design system will automatically export to `<domain>_design_system.md`.

## Model Context Protocol (MCP)

This project natively outputs an MCP StdioServer on port standard I/O streams via `mcp.js`. This allows AI assistants like Claude Desktop, Cursor, or Claude Code to dynamically pull UI style knowledge from the internet!

### Adding to Claude Code / Claude Desktop
Update your `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "desgn-scraper": {
      "command": "node",
      "args": ["/absolute/path/to/Desgn.md/mcp.js"]
    }
  }
}
```

Now Claude can run the `extract_design_system` tool automatically on any URL you chat about!
