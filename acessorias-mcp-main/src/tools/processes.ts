import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiGet } from "../api-client";

// A API espera códigos de status, não os nomes.
const PROC_STATUS_MAP: Record<string, string> = {
  "Em andamento": "A",
  "Concluído": "C",
};

// Traduz os filtros do MCP para os nomes de parâmetros da API de listagem.
function buildListParams(args: {
  ProcStatus?: string;
  ProcNome?: string;
  DtInitial?: string;
  DtFinal?: string;
  ProcConclusaoIni?: string;
  ProcConclusaoFim?: string;
}): Record<string, string> {
  const params: Record<string, string> = {};
  if (args.ProcStatus) params.ProcStatus = PROC_STATUS_MAP[args.ProcStatus] ?? args.ProcStatus;
  if (args.ProcNome) params.ProcNome = args.ProcNome;
  if (args.DtInitial) params.ProcInicioIni = args.DtInitial;
  if (args.DtFinal) params.ProcInicioFim = args.DtFinal;
  if (args.ProcConclusaoIni) params.ProcConclusaoIni = args.ProcConclusaoIni;
  if (args.ProcConclusaoFim) params.ProcConclusaoFim = args.ProcConclusaoFim;
  return params;
}

export function registerProcessTools(server: McpServer) {
  server.registerTool(
    "Consultar_Processos",
    {
      description:
        "Consulta processos pelo ID ou lista todos. Suporta filtro por empresa (CNPJ/CPF ou ID numérico), status, nome e período. Quando ProcEmpresa é informado e ProcID é 'ListAll', pagina automaticamente e filtra localmente.",
      inputSchema: z.object({
        ProcID: z.string().describe("ID do processo ou 'ListAll'"),
        ProcEmpresa: z
          .string()
          .optional()
          .describe("CNPJ, CPF ou ID numérico da empresa para filtrar processos"),
        ProcStatus: z
          .enum(["Em andamento", "Concluído"])
          .optional()
          .describe("Filtro por status do processo"),
        ProcNome: z.string().optional().describe("Filtro por nome do processo (busca parcial)"),
        DtInitial: z
          .string()
          .optional()
          .describe("Data inicial de criação no formato YYYY-MM-DD"),
        DtFinal: z
          .string()
          .optional()
          .describe("Data final de criação no formato YYYY-MM-DD"),
        ProcConclusaoIni: z.string().optional().describe("Data de conclusão inicial no formato YYYY-MM-DD"),
        ProcConclusaoFim: z.string().optional().describe("Data de conclusão final no formato YYYY-MM-DD"),
        Pagina: z.string().optional().describe("Número da página para paginação (ignorado quando ProcEmpresa é informado)"),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ ProcID, ProcEmpresa, ProcStatus, ProcNome, DtInitial, DtFinal, ProcConclusaoIni, ProcConclusaoFim, Pagina }) => {
      const listFilters = buildListParams({ ProcStatus, ProcNome, DtInitial, DtFinal, ProcConclusaoIni, ProcConclusaoFim });
      // Busca por empresa: pagina e filtra localmente
      if (ProcID === "ListAll" && ProcEmpresa) {
        const empresaLimpo = ProcEmpresa.replace(/\D/g, "");
        const isId = /^\d{1,6}$/.test(empresaLimpo) && empresaLimpo.length <= 6;
        const allResults: unknown[] = [];
        const MAX_PAGES = 200;
        let cancelled = false;
        const cancelTimer = setTimeout(() => { cancelled = true; }, 60_000);
        let page = 1;
        try {
          while (page <= MAX_PAGES && !cancelled) {
            const params: Record<string, string> = { ...listFilters, Pagina: String(page) };
            const data = await apiGet("/processes/ListAll", params) as unknown[];
            if (!Array.isArray(data) || data.length === 0) break;
            const filtered = data.filter((p: any) => {
              if (isId) return String(p.EmpID) === empresaLimpo;
              return (p.EmpCNPJ ?? "").replace(/\D/g, "") === empresaLimpo;
            });
            allResults.push(...filtered);
            if (data.length < 20) break;
            page++;
            await new Promise((r) => setTimeout(r, 300));
          }
        } finally {
          clearTimeout(cancelTimer);
        }
        const finalResults = allResults
          .filter((p: any) => !ProcStatus || p.ProcStatus === ProcStatus)
          .filter((p: any) => !ProcNome || p.ProcNome?.toLowerCase().includes(ProcNome.toLowerCase()));
        return {
          content: [{ type: "text", text: JSON.stringify({ value: finalResults, Count: finalResults.length }, null, 2) }],
        };
      }

      const params: Record<string, string> = { ...listFilters };
      if (Pagina) params.Pagina = Pagina;
      const data = await apiGet(
        `/processes/${ProcID}`,
        Object.keys(params).length ? params : undefined
      );
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    }
  );
}
