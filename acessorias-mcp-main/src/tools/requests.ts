import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiGet, apiPostForm } from "../api-client";

// Mapeamento conforme documentação da API: api.acessorias.com/documentation
const PRIORIDADE_MAP: Record<string, string> = {
  "Muito alta": "0",
  "Alta": "1",
  "Média": "2",
  "Baixa": "3",
};

const STATUS_EDICAO_MAP: Record<string, string> = {
  "Resolvendo": "R",
  "Cliente": "C",
  "Finalizada": "F",
};

// Filtro de listagem (GET /requests): a API espera códigos, não os nomes.
const STATUS_FILTRO_MAP: Record<string, string> = {
  "Nova": "A",
  "Resolvendo": "P",
  "Finalizada": "F",
  "Cliente": "C",
};

const TIPO_FILTRO_MAP: Record<string, string> = {
  "Interna": "I",
  "Externa": "E",
};

// Traduz os filtros do MCP para os nomes de parâmetros da API de listagem.
function buildListParams(args: {
  SolStatus?: string;
  SolTipo?: string;
  DtInitial?: string;
  DtFinal?: string;
  SolPrazoIni?: string;
  SolPrazoFim?: string;
  SolUltAtIni?: string;
  SolUltAtFim?: string;
}): Record<string, string> {
  const params: Record<string, string> = {};
  const { SolStatus, SolTipo } = args;
  // "Interna"/"Externa" eram aceitos em SolStatus; na API isso é o tipo da solicitação.
  if (SolStatus && STATUS_FILTRO_MAP[SolStatus]) params.SolStatus = STATUS_FILTRO_MAP[SolStatus];
  if (SolStatus && TIPO_FILTRO_MAP[SolStatus]) params.SolTipo = TIPO_FILTRO_MAP[SolStatus];
  if (SolTipo) params.SolTipo = TIPO_FILTRO_MAP[SolTipo] ?? SolTipo;
  if (args.DtInitial) params.SolAberturaIni = args.DtInitial;
  if (args.DtFinal) params.SolAberturaFim = args.DtFinal;
  if (args.SolPrazoIni) params.SolPrazoIni = args.SolPrazoIni;
  if (args.SolPrazoFim) params.SolPrazoFim = args.SolPrazoFim;
  if (args.SolUltAtIni) params.SolUltAtIni = args.SolUltAtIni;
  if (args.SolUltAtFim) params.SolUltAtFim = args.SolUltAtFim;
  return params;
}

export function registerRequestTools(server: McpServer) {
  server.registerTool(
    "Consultar_Solicitacoes",
    {
      description:
        "Consulta solicitações pelo ID ou lista todas. Suporta filtro por empresa (CNPJ/CPF ou ID), status e período. Quando filtrar por empresa, passa todas as páginas automaticamente.",
      inputSchema: z.object({
        SolID: z.string().describe("ID da solicitação ou 'ListAll'"),
        SolEmpresa: z
          .string()
          .optional()
          .describe("CNPJ, CPF ou ID numérico da empresa para filtrar solicitações"),
        SolStatus: z
          .enum(["Nova", "Resolvendo", "Cliente", "Finalizada", "Interna", "Externa"])
          .optional()
          .describe("Filtro por status da solicitação"),
        SolTipo: z.string().optional().describe("Filtro por tipo de solicitação"),
        DtInitial: z
          .string()
          .optional()
          .describe("Data inicial de criação no formato YYYY-MM-DD"),
        DtFinal: z
          .string()
          .optional()
          .describe("Data final de criação no formato YYYY-MM-DD"),
        SolPrazoIni: z.string().optional().describe("Prazo inicial no formato YYYY-MM-DD"),
        SolPrazoFim: z.string().optional().describe("Prazo final no formato YYYY-MM-DD"),
        SolUltAtIni: z.string().optional().describe("Última atualização, data inicial YYYY-MM-DD"),
        SolUltAtFim: z.string().optional().describe("Última atualização, data final YYYY-MM-DD"),
        Pagina: z.string().optional().describe("Número da página para paginação (ignorado quando SolEmpresa é informado)"),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ SolID, SolEmpresa, SolStatus, SolTipo, DtInitial, DtFinal, SolPrazoIni, SolPrazoFim, SolUltAtIni, SolUltAtFim, Pagina }) => {
      const listFilters = buildListParams({ SolStatus, SolTipo, DtInitial, DtFinal, SolPrazoIni, SolPrazoFim, SolUltAtIni, SolUltAtFim });
      // Busca por empresa: pagina e filtra localmente com delay para evitar rate limit
      if (SolID === "ListAll" && SolEmpresa) {
        const empresaLimpo = SolEmpresa.replace(/\D/g, "");
        const isId = /^\d{1,6}$/.test(empresaLimpo) && empresaLimpo.length <= 6;
        const allResults: unknown[] = [];
        const MAX_PAGES = 500;
        // Cancellation flag: evita loops órfãos se o cliente MCP desconectar
        let cancelled = false;
        const cancelTimer = setTimeout(() => { cancelled = true; }, 90_000);
        let page = 1;
        try {
          while (page <= MAX_PAGES && !cancelled) {
            const params: Record<string, string> = { ...listFilters, Pagina: String(page) };
            const data = await apiGet("/requests/ListAll", params) as unknown[];
            if (!Array.isArray(data) || data.length === 0) break;
            const filtered = data.filter((s: any) => {
              if (isId) return String(s.EmpID) === empresaLimpo;
              return (s.EmpCNPJ ?? "").replace(/\D/g, "") === empresaLimpo;
            });
            allResults.push(...filtered);
            if (data.length < 20) break;
            page++;
            await new Promise((r) => setTimeout(r, 300));
          }
        } finally {
          clearTimeout(cancelTimer);
        }
        const statusFiltered = SolStatus
          ? allResults.filter((s: any) => s.SolStatus === SolStatus)
          : allResults;
        return {
          content: [{ type: "text", text: JSON.stringify({ value: statusFiltered, Count: statusFiltered.length }, null, 2) }],
        };
      }

      const params: Record<string, string> = { ...listFilters };
      if (Pagina) params.Pagina = Pagina;
      const data = await apiGet(
        `/requests/${SolID}`,
        Object.keys(params).length ? params : undefined
      );
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    }
  );

  server.registerTool(
    "Criar_Solicitacao",
    {
      description:
        "Cria uma nova solicitação no Acessorias. Campos obrigatórios: assunto, empresa, departamento, prioridade, descricao.",
      inputSchema: z.object({
        assunto: z.string().max(100).describe("Assunto/título da solicitação (máx. 100 caracteres)"),
        empresa: z.string().describe("ID numérico ou CNPJ da empresa"),
        departamento: z.string().describe("ID numérico do departamento responsável"),
        prioridade: z
          .enum(["Muito alta", "Alta", "Média", "Baixa"])
          .describe("Prioridade da solicitação"),
        descricao: z.string().describe("Descrição ou primeiro comentário da solicitação"),
        tipo: z
          .enum(["Interna", "Externa"])
          .optional()
          .describe("Tipo da solicitação (padrão: Externa)"),
        data_prazo: z
          .string()
          .optional()
          .describe("Prazo no formato YYYY-MM-DD"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ assunto, empresa, departamento, prioridade, descricao, tipo, data_prazo }) => {
      const fields: Record<string, string> = {
        assunto,
        empresa,
        departamento,
        prioridade: PRIORIDADE_MAP[prioridade],
        descricao,
      };
      if (tipo) fields.tipo = tipo === "Interna" ? "I" : "E";
      if (data_prazo) fields.data_prazo = data_prazo;
      const data = await apiPostForm("/requests", fields);
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    }
  );

  server.registerTool(
    "Atualizar_Solicitacao",
    {
      description:
        "Atualiza uma solicitação existente. Para comentar: forneça descricao + statusSol juntos. Para reabrir uma finalizada: reabrir=true + statusSol. Comentário privado: comentarioPrivado=true (só em solicitações externas).",
      inputSchema: z.object({
        id: z.string().describe("ID da solicitação a ser atualizada"),
        statusSol: z
          .enum(["Resolvendo", "Cliente", "Finalizada"])
          .optional()
          .describe("Novo status. Obrigatório quando há descricao. Resolvendo=R, Cliente=C, Finalizada=F"),
        descricao: z
          .string()
          .optional()
          .describe("Comentário a adicionar. Obrigatório ao mudar status ou ao reabrir."),
        assunto: z.string().optional().describe("Novo assunto (se diferente do atual)"),
        data_prazo: z.string().optional().describe("Novo prazo no formato YYYY-MM-DD"),
        departamento: z.string().optional().describe("ID do novo departamento"),
        tipo: z
          .enum(["Interna", "Externa"])
          .optional()
          .describe("Mudar tipo da solicitação"),
        comentarioPrivado: z
          .boolean()
          .optional()
          .describe("true = comentário privado (válido apenas em solicitações externas)"),
        reabrir: z
          .boolean()
          .optional()
          .describe("true = reabrir solicitação finalizada. Requer statusSol Resolvendo ou Cliente."),
      }),
      annotations: { readOnlyHint: false, idempotentHint: false },
    },
    async ({ id, statusSol, descricao, assunto, data_prazo, departamento, tipo, comentarioPrivado, reabrir }) => {
      const fields: Record<string, string> = {};
      if (statusSol) fields.statusSol = STATUS_EDICAO_MAP[statusSol];
      if (descricao) fields.descricao = descricao;
      if (assunto) fields.assunto = assunto;
      if (data_prazo) fields.data_prazo = data_prazo;
      if (departamento) fields.departamento = departamento;
      if (tipo) fields.tipo = tipo === "Interna" ? "I" : "E";
      if (comentarioPrivado === true) fields.descPrivate = "S";
      if (reabrir === true) fields.reabrir = "1";
      const data = await apiPostForm(`/requests/${id}`, fields);
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    }
  );
}
