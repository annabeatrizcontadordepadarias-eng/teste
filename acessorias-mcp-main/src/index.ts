import express, { Request, Response, NextFunction } from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { config } from "./config";
import { registerCompanyTools } from "./tools/companies";
import { registerContactTools } from "./tools/contacts";
import { registerTagTools } from "./tools/tags";
import { registerDeliveryTools } from "./tools/deliveries";
import { registerDepartmentTools } from "./tools/departments";
import { registerInvoiceTools } from "./tools/invoices";
import { registerProcessTools } from "./tools/processes";
import { registerRequestTools } from "./tools/requests";
import { registerOverviewTools } from "./tools/overview";

function createMcpServer(): McpServer {
  const server = new McpServer({
    name: "acessorias-mcp",
    version: "1.0.0",
  });

  registerCompanyTools(server);
  registerContactTools(server);
  registerTagTools(server);
  registerDeliveryTools(server);
  registerDepartmentTools(server);
  registerInvoiceTools(server);
  registerProcessTools(server);
  registerRequestTools(server);
  registerOverviewTools(server);

  return server;
}

const app = express();
app.use(express.json());

// Auth middleware — verifica MCP_SECRET_KEY se configurado
app.use("/mcp", (req: Request, res: Response, next: NextFunction) => {
  if (!config.mcpSecretKey) {
    return next();
  }
  const authHeader = req.headers.authorization ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (token !== config.mcpSecretKey) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
});

// Endpoint MCP — cada request cria um servidor stateless
app.all("/mcp", async (req: Request, res: Response) => {
  const server = createMcpServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
  res.on("finish", () => server.close());
});

app.get("/health", (_req: Request, res: Response) => {
  res.json({ status: "ok", service: "acessorias-mcp" });
});

app.listen(config.port, () => {
  console.log(`Acessorias MCP Server running on port ${config.port}`);
  console.log(`MCP endpoint: http://localhost:${config.port}/mcp`);
  console.log(`Auth: ${config.mcpSecretKey ? "enabled" : "disabled (MCP_SECRET_KEY not set)"}`);
});
