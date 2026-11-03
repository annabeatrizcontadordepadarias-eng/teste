import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiGet } from "../api-client";

export function registerDeliveryTools(server: McpServer) {
  server.registerTool(
    "Consultar_Entregas",
    {
      description:
        "Consulta entregas/obrigações fiscais e contábeis. Para listar um período use identifier='ListAll' com DtInitial e DtFinal (formato YYYY-MM-DD). Para buscar uma entrega específica, informe o ID numérico no identifier — as datas são opcionais nesse caso.",
      inputSchema: z.object({
        identifier: z.string().describe("ID numérico da entrega ou 'ListAll' para listar por período"),
        DtInitial: z
          .string()
          .optional()
          .describe("Data inicial no formato YYYY-MM-DD (obrigatório quando identifier='ListAll')"),
        DtFinal: z
          .string()
          .optional()
          .describe("Data final no formato YYYY-MM-DD (obrigatório quando identifier='ListAll')"),
        DtLastDH: z
          .string()
          .optional()
          .describe(
            "Alterados desde esta data/hora (YYYY-MM-DD ou YYYY-MM-DD HH:MM:SS). A API exige este campo com 'ListAll' e só aceita o dia atual ou o anterior; se não informado, usa o dia anterior."
          ),
        situation: z
          .string()
          .optional()
          .describe("Situação da entrega: pending, read, delivered (separadas por vírgula)"),
        Pagina: z.string().optional().describe("Número da página para paginação (50 por página)"),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ identifier, DtInitial, DtFinal, DtLastDH, situation, Pagina }) => {
      const params: Record<string, string> = {};
      if (DtInitial) params.DtInitial = DtInitial;
      if (DtFinal) params.DtFinal = DtFinal;
      if (situation) params.situation = situation;
      if (Pagina) params.Pagina = Pagina;
      if (DtLastDH) {
        params.DtLastDH = DtLastDH;
      } else if (identifier === "ListAll") {
        // Documentação da API: DtLastDH é obrigatório com ListAll (aceita só hoje e/ou ontem).
        // Sem ele a API devolvia vazio, e o MCP mostrava "null".
        const ontem = new Date(Date.now() - 24 * 60 * 60 * 1000);
        params.DtLastDH = ontem.toISOString().slice(0, 10);
      }
      const data = await apiGet(`/deliveries/${identifier}`, Object.keys(params).length ? params : undefined);
      return {
        // Lista vazia deixa claro que não há entregas, em vez de "null".
        content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }],
      };
    }
  );
}
