"use client";

import { QRCodeSVG } from "qrcode.react";
import { partyUrl } from "@/lib/party/types";

/** QR Code que leva o celular direto para a festa. Preto no branco, para qualquer câmera ler. */
export function PartyQr({ base, code, className }: { base: string; code: string; className?: string }) {
  return (
    <div className={`qr ${className ?? ""}`}>
      <QRCodeSVG value={partyUrl(base, code)} size={512} marginSize={2} bgColor="#ffffff" fgColor="#000000" title={`Entrar na festa ${code}`} />
    </div>
  );
}
