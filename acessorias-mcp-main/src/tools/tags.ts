import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiGet } from "../api-client";

export function registerTagTools(server: McpServer) {
  server.registerTool(
    "Consultar_Tags",
    {
      description: "Consulta tags pelo ID ou lista todas as tags. Use 'ListAll' para listar todas.",
      inputSchema: z.object({
        identifier: z.string().describe("ID numérico da tag ou 'ListAll' para listar todas"),
        Pagina: z
          .string()
          .optional()
          .describe("Número da página para paginação"),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ identifier, Pagina }) => {
      const data = await apiGet(`/tags/${identifier}`, Pagina ? { Pagina } : undefined);
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    }
  );
}
