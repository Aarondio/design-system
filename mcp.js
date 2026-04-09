#!/usr/bin/env node

/**
 * Desgn.md MCP Server
 * Exposes the design system extractor as an AI-accessible tool via Stdio.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { extractDesignData } from "./src/extractor.js";
import { generateDesignMarkdown, generateDesignJSON } from "./src/generator.js";

// Ensure Puppeteer ignores global tmp permission issues when run via MCP
import { resolve } from "path";
import { mkdirSync } from "fs";

const localTmp = resolve('./.tmp');
mkdirSync(localTmp, { recursive: true });
process.env.TMPDIR = localTmp;
process.env.PUPPETEER_CACHE_DIR = resolve('./.cache');

const server = new McpServer({
  name: "desgn-md-extractor",
  version: "1.0.0",
});

server.tool(
  "extract_design_system",
  "Extracts the complete design system (colors, typography, spacing, CSS variables, components) from a target website URL.",
  {
    url: z.string().url().describe("The full URL of the website to analyze (e.g. https://stripe.com)"),
    format: z.enum(["markdown", "json"]).default("markdown").describe("The preferred output format: 'markdown' (for direct reading and copy/paste) or 'json' (for programmatic parsing)."),
  },
  async ({ url, format }) => {
    try {
      // Basic normalization
      let targetUrl = url;
      if (!targetUrl.startsWith('http://') && !targetUrl.startsWith('https://')) {
        targetUrl = `https://${url}`;
      }

      const rawData = await extractDesignData(targetUrl, {
        headless: true,
        verbose: false,
      });

      let content;
      if (format === "json") {
        const jsonData = generateDesignJSON(rawData);
        content = JSON.stringify(jsonData, null, 2);
      } else {
        content = generateDesignMarkdown(rawData);
      }

      return {
        content: [{ type: "text", text: content }],
      };
    } catch (error) {
      return {
        content: [{ type: "text", text: `Extraction failed: ${error.message}` }],
        isError: true,
      };
    }
  }
);

// Start the server using Standard I/O (required for local MCP clients like Claude or Cursor)
const transport = new StdioServerTransport();
server.connect(transport).catch((err) => {
  console.error("Failed to start MCP server:", err);
  process.exit(1);
});
