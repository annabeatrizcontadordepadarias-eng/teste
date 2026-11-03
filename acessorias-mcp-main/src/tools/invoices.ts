import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiGet } from "../api-client";

export function registerInvoiceTools(server: McpServer) {
  server.registerTool(
    "Consultar_Faturas",
    {
      description:
        "Consulta faturas/cobranças pelo ID ou lista todas. Suporta filtro por período e paginação.",
      inputSchema: z.object({
        identifier: z.string().describe("ID da fatura ou 'ListAll'"),
        DtInitial: z
          .string()
          .optional()
          .describe("Data inicial de criação no formato YYYY-MM-DD"),
        DtFinal: z
          .string()
          .optional()
          .describe("Data final de criação no formato YYYY-MM-DD"),
        Pagina: z.string().optional().describe("Número da página para paginação"),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ identifier, DtInitial, DtFinal, Pagina }) => {
      const params: Record<string, string> = {};
      if (DtInitial) params.DtInitial = DtInitial;
      if (DtFinal) params.DtFinal = DtFinal;
      if (Pagina) params.Pagina = Pagina;
      const data = await apiGet(`/invoices/${identifier}`, Object.keys(params).length ? params : undefined);
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    }
  );
}
