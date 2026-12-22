import "server-only";
import { headers } from "next/headers";
import { networkInterfaces } from "node:os";

/** Só em desenvolvimento: endereço do notebook na rede Wi-Fi, para o QR Code funcionar no celular. */
export async function getLanOrigin(): Promise<string | null> {
  if (process.env.NODE_ENV !== "development") return null;
  const port = (await headers()).get("host")?.split(":")[1] ?? "3000";
  const ip = Object.values(networkInterfaces())
    .flat()
    .find((n) => n && n.family === "IPv4" && !n.internal && /^(192\.168|10)\./.test(n.address))?.address;
  return ip ? `http://${ip}:${port}` : null;
}
