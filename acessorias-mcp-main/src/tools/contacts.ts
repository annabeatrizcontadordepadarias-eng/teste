import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiPost } from "../api-client";

export function registerContactTools(server: McpServer) {
  server.registerTool(
    "Criar_ou_Atualizar_Contato",
    {
      description:
        "Adiciona ou edita um contato vinculado a uma empresa. O identifier é o CNPJ/CPF da empresa.",
      inputSchema: z.object({
        identifier: z.string().describe("CNPJ ou CPF da empresa ao qual o contato pertence"),
        nome: z.string().describe("Nome completo do contato"),
        email: z.string().email().describe("E-mail do contato"),
        cargo: z.string().optional().describe("Cargo ou função do contato"),
        telefone: z.string().optional().describe("Telefone do contato"),
      }),
      annotations: { readOnlyHint: false, idempotentHint: true },
    },
    async ({ identifier, ...body }) => {
      const data = await apiPost(`/contacts/${identifier}`, body);
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    }
  );
}
