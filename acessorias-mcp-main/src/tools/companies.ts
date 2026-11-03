import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiGet, apiPost } from "../api-client";

export function registerCompanyTools(server: McpServer) {
  server.registerTool(
    "Consultar_Empresas",
    {
      description:
        "Consulta empresa pelo CNPJ/CPF ou lista todas. Use 'ListAll' para listar. Se informar Nome, busca por nome/razão social ou nome fantasia (filtragem local). CNPJ/CPF pode ser com ou sem formatação.",
      inputSchema: z.object({
        identifier: z
          .string()
          .describe("CNPJ, CPF da empresa ou 'ListAll' para listar todas"),
        Nome: z
          .string()
          .optional()
          .describe("Filtro por nome, razão social ou nome fantasia (usado junto com identifier='ListAll')"),
        Status: z
          .enum(["Ativa", "Inativa"])
          .optional()
          .describe("Filtro por status da empresa (usado junto com identifier='ListAll')"),
        Pagina: z
          .string()
          .optional()
          .describe("Número da página para paginação (ignorado quando Nome é informado)"),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ identifier, Nome, Status, Pagina }) => {
      // Busca por nome: pagina tudo e filtra localmente
      if (identifier === "ListAll" && Nome) {
        const nomeLower = Nome.toLowerCase();
        const allResults: unknown[] = [];
        const MAX_PAGES = 20;
        let page = 1;
        while (page <= MAX_PAGES) {
          const data = await apiGet("/companies/ListAll", { Pagina: String(page) }) as unknown[];
          if (!Array.isArray(data) || data.length === 0) break;
          const filtered = data.filter((e: any) => {
            const matchNome = (e.Razao ?? "").toLowerCase().includes(nomeLower) ||
                              (e.Fantasia ?? "").toLowerCase().includes(nomeLower);
            const matchStatus = !Status || e.Status === Status;
            return matchNome && matchStatus;
          });
          allResults.push(...filtered);
          if (data.length < 20) break;
          page++;
          await new Promise((r) => setTimeout(r, 300));
        }
        return {
          content: [{ type: "text", text: JSON.stringify({ value: allResults, Count: allResults.length }, null, 2) }],
        };
      }

      const params: Record<string, string> = {};
      if (Pagina) params.Pagina = Pagina;
      const data = await apiGet(`/companies/${identifier}`, Object.keys(params).length ? params : undefined);
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    }
  );

  server.registerTool(
    "Criar_ou_Atualizar_Empresa",
    {
      description:
        "Cria ou atualiza uma empresa no Acessorias. Se o CNPJ/CPF já existir, atualiza o registro.",
      inputSchema: z.object({
        cnpj_cpf: z.string().describe("CNPJ ou CPF da empresa (apenas números)"),
        nome_razao: z.string().describe("Razão social ou nome completo"),
        nome_fantasia: z.string().optional().describe("Nome fantasia"),
        telefone: z.string().optional().describe("Telefone de contato"),
        email: z.string().optional().describe("E-mail principal"),
        departamento: z.string().optional().describe("ID do departamento responsável"),
        tags: z
          .array(z.number())
          .optional()
          .describe("Lista de IDs de tags para associar"),
      }),
      annotations: { readOnlyHint: false, idempotentHint: true },
    },
    async (body) => {
      const data = await apiPost("/companies", body);
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    }
  );
}
