#!/usr/bin/env node
/**
 * Shoal MCP server. Speaks MCP over stdio and exposes every tool in @shoal/core.
 *
 *   claude mcp add shoal -- npx -y shoal-mcp
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { Shoal, ShoalError, toolNames, tools, runTool } from "@shoal/core";
import { ZodError } from "zod";

const shoal = new Shoal();
const server = new McpServer(
  { name: "shoal", version: "0.1.0" },
  {
    instructions:
      "Live ASX market data, delayed about 20 minutes, prices in AUD. If you only have a company name, call search_securities first. Price changes are price-only and exclude dividends and franking. This is market data, not financial advice.",
  },
);

for (const name of toolNames) {
  const tool = tools[name];
  server.registerTool(
    name,
    {
      title: tool.title,
      description: tool.description,
      inputSchema: tool.input,
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async (args: unknown) => {
      try {
        const result = await runTool(shoal, name, args);
        return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }] };
      } catch (err) {
        // Errors go back to the model as text it can act on, not as a crashed call.
        const message =
          err instanceof ShoalError
            ? `${err.code}: ${err.message}`
            : err instanceof ZodError
              ? `Bad arguments: ${err.issues.map((i) => `${i.path.join(".") || "input"} ${i.message}`).join("; ")}`
              : `Unexpected error: ${(err as Error).message}`;
        return { isError: true, content: [{ type: "text" as const, text: message }] };
      }
    },
  );
}

await server.connect(new StdioServerTransport());
