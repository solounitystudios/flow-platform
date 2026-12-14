"use client";

import { useEffect, useRef } from "react";
import QRCode from "qrcode";

export function QrCode({ value, size = 180, className, onResult }: { value: string; size?: number; className?: string; onResult?: (status: "ready" | "failed") => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    let active = true;
    QRCode.toCanvas(canvasRef.current, value, {
      width: size,
      margin: 1,
      color: { dark: "#1a1150", light: "#ffffff" },
    }).then(() => { if (active) onResult?.("ready"); }, () => { if (active) onResult?.("failed"); });
    return () => { active = false; };
  }, [value, size, onResult]);

  return <canvas ref={canvasRef} className={className} width={size} height={size} />;
}
