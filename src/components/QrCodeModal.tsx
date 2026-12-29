import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, QrCode, X } from 'lucide-react';
import { triggerFileDownload } from '../utils/validation';

interface QrCodeModalProps {
  roomCode: string;
  shareUrl: string;
  onClose: () => void;
}

export function QrThumbnail({ shareUrl, onClick }: { shareUrl: string; onClick: () => void }) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(shareUrl, {
      width: 180,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0b0e14', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [shareUrl]);

  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative flex h-24 w-24 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border gq-divider bg-white p-1.5 shadow-sm transition hover:scale-[1.03] hover:border-cyan-400 focus-visible:outline-2 focus-visible:outline-cyan-400"
      title="Ampliar código QR para proyectar"
      aria-label="Ampliar código QR para proyectar"
    >
      {dataUrl ? (
        <img src={dataUrl} alt="Código QR de la sala" className="h-full w-full object-contain" />
      ) : (
        <QrCode className="h-8 w-8 gq-muted" />
      )}
      <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/75 py-0.5 text-center text-[10px] font-semibold tracking-wide gq-accent-text opacity-0 transition group-hover:opacity-100">
        Ampliar QR
      </span>
    </button>
  );
}

export function QrCodeModal({ roomCode, shareUrl, onClose }: QrCodeModalProps) {
  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toString(shareUrl, {
      type: 'svg',
      margin: 2,
      width: 512,
      errorCorrectionLevel: 'M',
      color: { dark: '#0b0e14', light: '#ffffff' },
    })
      .then((svg) => {
        if (active) setSvgMarkup(svg);
      })
      .catch(() => {
        if (active) setSvgMarkup('');
      });

    QRCode.toDataURL(shareUrl, {
      width: 720,
      margin: 3,
      errorCorrectionLevel: 'M',
      color: { dark: '#0b0e14', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [shareUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownloadSvg = () => {
    if (!svgMarkup) return;
    triggerFileDownload(`ghostquiz-qr-${roomCode}.svg`, svgMarkup, 'image/svg+xml;charset=utf-8');
  };

  const handleDownloadPng = async () => {
    try {
      const qrCanvas = document.createElement('canvas');
      await QRCode.toCanvas(qrCanvas, shareUrl, {
        width: 760,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: '#0b0e14', light: '#ffffff' },
      });

      const poster = document.createElement('canvas');
      poster.width = 960;
      poster.height = 1120;
      const ctx = poster.getContext('2d');
      if (!ctx) return;

      // Clean high-contrast projector poster
      ctx.fillStyle = '#0b0e14';
      ctx.fillRect(0, 0, poster.width, poster.height);

      ctx.fillStyle = '#ffffff';
      const pad = 100;
      ctx.fillRect(pad, 150, 760, 760);
      ctx.drawImage(qrCanvas, pad, 150, 760, 760);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 28px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GHOSTQUIZ · ESCANEA PARA UNIRTE', poster.width / 2, 74);

      ctx.fillStyle = '#22d3ee';
      ctx.font = '800 54px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(`SALA: ${roomCode}`, poster.width / 2, 126);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '500 22px system-ui, -apple-system, sans-serif';
      const displayUrl = shareUrl.length > 68 ? `${shareUrl.slice(0, 65)}…` : shareUrl;
      ctx.fillText(displayUrl, poster.width / 2, 980);

      ctx.fillStyle = '#64748b';
      ctx.font = '500 20px system-ui, -apple-system, sans-serif';
      ctx.fillText('También puedes entrar escribiendo el código de 6 letras.', poster.width / 2, 1028);

      const pngUrl = poster.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = `ghostquiz-qr-${roomCode}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border gq-divider gq-card p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wider gq-accent-text uppercase">
              Acceso rápido desde móvil
            </p>
            <h2 id="qr-modal-title" className="mt-1 font-display text-2xl font-bold gq-text">
              Sala <span className="font-mono tracking-[0.18em] gq-accent-text">{roomCode}</span>
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border gq-divider gq-card-subtle p-2 gq-muted transition hover:border-cyan-500 hover:opacity-80"
            aria-label="Cerrar código QR"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 flex flex-col items-center">
          <div className="flex h-72 w-72 items-center justify-center overflow-hidden rounded-2xl border-4 border-white bg-white p-3 shadow-lg sm:h-80 sm:w-80">
            {dataUrl ? (
              <img
                src={dataUrl}
                alt={`Código QR para unirse a la sala ${roomCode}`}
                className="h-full w-full object-contain"
              />
            ) : (
              <QrCode className="h-16 w-16 gq-muted" />
            )}
          </div>
          <p className="mt-4 max-w-full truncate font-mono text-xs gq-muted">{shareUrl}</p>
        </div>

        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-center">
          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-cyan-400 px-4 py-2.5 text-sm font-semibold text-[#090d16] transition hover:bg-cyan-300"
          >
            <Download className="h-4 w-4 shrink-0" />
            Descargar PNG
          </button>
          <button
            type="button"
            onClick={handleDownloadSvg}
            className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl border gq-divider gq-card-subtle px-4 py-2.5 text-sm font-medium gq-text transition hover:border-cyan-400/60 hover:opacity-80"
          >
            <Download className="h-4 w-4 shrink-0" />
            Descargar SVG
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl border gq-divider gq-card-subtle px-4 py-2.5 text-sm font-medium gq-text transition hover:border-cyan-400/60 hover:opacity-80"
          >
            {copied ? (
              <Check className="h-4 w-4 shrink-0 gq-emerald-text" />
            ) : (
              <Copy className="h-4 w-4 shrink-0" />
            )}
            {copied ? 'Copiado' : 'Copiar enlace'}
          </button>
        </div>
      </div>
    </div>
  );
}
