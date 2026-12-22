/**
 * Importa todos os canais de src/config/channels.ts para a tabela songs.
 * Uso: npm run import
 *      npm run import -- --limite=60   (para depois de 60 segundos e continua na próxima vez)
 */
import { syncCatalog } from "@/lib/catalog/import";

async function main() {
  const started = Date.now();
  const arg = process.argv.find((a) => a.startsWith("--limite="));
  const timeLimitMs = arg ? Number(arg.split("=")[1]) * 1000 : Infinity;
  const { configured, processed } = await syncCatalog({ timeLimitMs, log: (m) => console.log(m) });
  if (configured === 0) {
    console.log("Nenhum canal configurado. Adicione canais em src/config/channels.ts.");
    return;
  }
  console.log("\nResumo:");
  for (const r of processed) {
    console.log(
      `- ${r.title ?? r.key}: ${r.complete ? "ok" : "incompleto"}; ${r.kept} músicas; ${r.removed} removidas${r.error ? `; erro: ${r.error}` : ""}`,
    );
  }
  console.log(`Tempo: ${Math.round((Date.now() - started) / 1000)}s`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
