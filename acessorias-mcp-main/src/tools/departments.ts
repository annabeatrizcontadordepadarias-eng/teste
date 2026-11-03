import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiGet } from "../api-client";

export function registerDepartmentTools(server: McpServer) {
  server.registerTool(
    "Consultar_Departamentos",
    {
      description:
        "Consulta departamentos pelo ID ou lista todos. Use 'ListAll' para listar todos os departamentos.",
      inputSchema: z.object({
        identifier: z.string().describe("ID do departamento ou 'ListAll'"),
        Pagina: z.string().optional().describe("Número da página para paginação"),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ identifier, Pagina }) => {
      const data = await apiGet(`/departments/${identifier}`, Pagina ? { Pagina } : undefined);
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    }
  );
}
