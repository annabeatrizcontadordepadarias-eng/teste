export const config = {
  acessoriasApiToken: process.env.ACESSORIAS_API_TOKEN ?? "",
  acessoriasBaseUrl: "https://api.acessorias.com",
  mcpSecretKey: process.env.MCP_SECRET_KEY ?? "",
  port: parseInt(process.env.PORT ?? "3000", 10),
};

if (!config.acessoriasApiToken) {
  console.error("ACESSORIAS_API_TOKEN is required");
  process.exit(1);
}
