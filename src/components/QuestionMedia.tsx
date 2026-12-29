import { useState } from 'react';
import { ImageOff, Terminal } from 'lucide-react';

export function QuestionCodeBlock({ codigo, compact = false }: { codigo?: string; compact?: boolean }) {
  if (!codigo || !codigo.trim()) return null;

  return (
    <div className="gq-code-block rounded-xl border overflow-hidden">
      <div className="px-3 py-1.5 border-b border-white/10 flex items-center gap-1.5 text-[11px] font-mono opacity-80">
        <Terminal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Salida / comando</span>
      </div>
      <pre
        className={`font-mono overflow-x-auto leading-relaxed whitespace-pre-wrap break-words ${
          compact ? 'px-3 py-2 text-[11px]' : 'px-4 py-3 text-xs sm:text-sm'
        }`}
      >
        <code>{codigo}</code>
      </pre>
    </div>
  );
}

export function QuestionImage({
  imagen,
  imagenAlt,
  compact = false,
}: {
  imagen?: string;
  imagenAlt?: string;
  compact?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (!imagen || !imagen.trim()) return null;

  if (failed) {
    return (
      <div className="gq-card-subtle rounded-xl border p-4 flex items-center justify-center gap-2 text-xs gq-muted">
        <ImageOff className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{imagenAlt || 'No se pudo cargar la imagen adjunta.'}</span>
      </div>
    );
  }

  return (
    <figure className="gq-card-subtle rounded-xl border overflow-hidden flex flex-col items-center justify-center p-2">
      <img
        src={imagen}
        alt={imagenAlt || 'Imagen de apoyo de la pregunta'}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-full object-contain rounded-lg ${compact ? 'max-h-36' : 'max-h-64'}`}
      />
      {imagenAlt && !compact && (
        <figcaption className="mt-1.5 text-[11px] gq-subtle text-center">{imagenAlt}</figcaption>
      )}
    </figure>
  );
}
