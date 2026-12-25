/** Started by Claude Desktop, Claude Code and other MCP apps on this computer. */
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createMcpServer } from "./mcp.ts";

console.log = console.error; // stdout belongs to the protocol
await createMcpServer(process.env.QP_PUBLIC_URL || `http://localhost:${process.env.PORT || 4310}`).connect(new StdioServerTransport());
