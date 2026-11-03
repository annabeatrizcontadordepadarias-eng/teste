import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiGet } from "../api-client";

export function registerOverviewTools(server: McpServer) {
  server.registerTool(
    "Visao_Geral_Empresa",
    {
      description:
        "Retorna um resumo completo de uma empresa em uma única chamada: dados cadastrais, solicitações abertas/em andamento e processos ativos. Use quando o usuário perguntar sobre o status geral de uma empresa, quais pendências ela tem, ou quiser um panorama rápido. Aceita CNPJ, CPF (com ou sem formatação) ou ID numérico da empresa.",
      inputSchema: z.object({
        identifier: z
          .string()
          .describe("CNPJ, CPF (com ou sem formatação) ou ID numérico da empresa"),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ identifier }) => {
      const identifierLimpo = identifier.replace(/\D/g, "");
      const isId = /^\d{1,6}$/.test(identifierLimpo) && identifierLimpo.length <= 6;

      // 1. Dados da empresa
      const empresa = await apiGet(`/companies/${identifier}`);
      if (!empresa) {
        return {
          content: [{ type: "text", text: JSON.stringify({ erro: "Empresa não encontrada. Verifique o CNPJ/CPF ou ID informado." }) }],
        };
      }

      const emp = empresa as any;

      // Cancellation flag: evita loops órfãos se o cliente MCP desconectar durante a paginação
      let cancelled = false;
      const cancelTimer = setTimeout(() => { cancelled = true; }, 90_000);

      try {
        // 2. Solicitações abertas (Nova, Resolvendo, Cliente) — pagina tudo
        const solicitacoesAbertas: unknown[] = [];
        const statusAbertos = new Set(["Nova", "Resolvendo", "Cliente"]);
        const MAX_PAGES = 500;
        let page = 1;
        while (page <= MAX_PAGES && !cancelled) {
          const data = await apiGet("/requests/ListAll", { Pagina: String(page) }) as unknown[];
          if (!Array.isArray(data) || data.length === 0) break;
          const filtered = data.filter((s: any) => {
            const matchEmpresa = isId
              ? String(s.EmpID) === identifierLimpo
              : (s.EmpCNPJ ?? "").replace(/\D/g, "") === identifierLimpo;
            return matchEmpresa && statusAbertos.has(s.SolStatus);
          });
          solicitacoesAbertas.push(...filtered);
          if (data.length < 20) break;
          page++;
          await new Promise((r) => setTimeout(r, 300));
        }

        // 3. Processos ativos (Em andamento)
        const processosAtivos: unknown[] = [];
        page = 1;
        while (page <= 200 && !cancelled) {
          const data = await apiGet("/processes/ListAll", { Pagina: String(page) }) as unknown[];
          if (!Array.isArray(data) || data.length === 0) break;
          const filtered = data.filter((p: any) => {
            const matchEmpresa = isId
              ? String(p.EmpID) === identifierLimpo
              : (p.EmpCNPJ ?? "").replace(/\D/g, "") === identifierLimpo;
            return matchEmpresa && p.ProcStatus === "Em andamento";
          });
          processosAtivos.push(...filtered);
          if (data.length < 20) break;
          page++;
          await new Promise((r) => setTimeout(r, 300));
        }

        const resultado = {
          empresa: emp,
          resumo: {
            solicitacoes_abertas: solicitacoesAbertas.length,
            processos_ativos: processosAtivos.length,
          },
          solicitacoes_abertas: solicitacoesAbertas,
          processos_ativos: processosAtivos,
        };

        return {
          content: [{ type: "text", text: JSON.stringify(resultado, null, 2) }],
        };
      } finally {
        clearTimeout(cancelTimer);
      }
    }
  );
}
