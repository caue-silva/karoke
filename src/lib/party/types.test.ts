import { describe, expect, it } from "vitest";
import { guestBaseUrl, partyUrl, siteHost } from "./types";

describe("endereço para os celulares", () => {
  const lan = "http://192.168.3.56:3000";
  it("TV em localhost manda o celular para o IP da rede", () => {
    expect(guestBaseUrl("http://localhost:3000", lan, "")).toBe(lan);
    expect(partyUrl(guestBaseUrl("http://localhost:3000", lan, ""), "H3KZ")).toBe(`${lan}/festa/H3KZ`);
  });
  it("sem rede, fica no próprio endereço", () => {
    expect(guestBaseUrl("http://localhost:3000", null, "")).toBe("http://localhost:3000");
  });
  it("publicado, usa o endereço do site", () => {
    expect(guestBaseUrl("https://festa.vercel.app", null, "")).toBe("https://festa.vercel.app");
    expect(siteHost(guestBaseUrl("http://localhost:3000", lan, "https://festa.com/"))).toBe("festa.com");
  });
});
