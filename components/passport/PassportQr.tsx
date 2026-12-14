"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import QRCode from "qrcode";

type Props = { url: string; username: string; pending: boolean };

export function PassportQr({ url, username, pending }: Props) {
  const [result, setResult] = useState<{ url: string; png: string | null }>();
  const ready = result?.url === url ? result : undefined;
  const png = ready?.png;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(url, {
      width: 768,
      margin: 4,
      errorCorrectionLevel: "M",
      color: { dark: "#000000", light: "#ffffff" },
    }).then(
      (data) => { if (active) setResult({ url, png: data }); },
      () => { if (active) setResult({ url, png: null }); },
    );
    return () => { active = false; };
  }, [url]);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-4">
        {png && !pending && (
          // A local data URL can be saved directly from Safari or Photos, without an image server.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={png} alt="QR code for this public FLOW Passport" width={160} height={160}
            className="size-40 max-w-full rounded-lg bg-white" />
        )}
        <div className="min-w-0">
          <p className="text-sm font-semibold" role="status">
            {pending ? "Updating visibility…" : png ? "Scan to view Passport" : ready ? "QR unavailable. You can still copy the link." : "Preparing QR…"}
          </p>
          <p className="break-all text-xs text-ink-500">{url}</p>
        </div>
      </div>
      {png && !pending && (
        <>
          <a href={png} download={`flow-passport-${username}.png`}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-ink-200 px-3 text-sm font-medium hover:bg-ink-50 dark:border-ink-700 dark:hover:bg-ink-800">
            <Download className="h-4 w-4" aria-hidden="true" /> Save QR image
          </a>
          <p className="text-xs text-ink-500">On iPhone or iPad, you can also touch and hold the image to save it.</p>
        </>
      )}
    </div>
  );
}
