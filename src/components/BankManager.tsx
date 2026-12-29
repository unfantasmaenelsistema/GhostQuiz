import { useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  FileJson,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { Difficulty, ManagedBank, Question, TrackConfig } from '../types';
import { BLANK_TEMPLATE_BANK, buildDemoManagedBanks } from '../data/demoBanks';
import { buildIfct0209ManagedBanks } from '../data/ifct0209Banks';
import { buildIfct0210ManagedBanks } from '../data/ifct0210Banks';
import {
  TOPIC_COLOR_PRESETS,
  countBankDifficulties,
  difficultyLabel,
  isValidImageUrl,
  slugifyId,
  stripBankForExport,
  triggerFileDownload,
  validateQuestionBank,
} from '../utils/validation';
import { QuestionCodeBlock, QuestionImage } from './QuestionMedia';

interface BankManagerProps {
  banks: ManagedBank[];
  track: TrackConfig;
  onChange: (banks: ManagedBank[]) => void;
  onClose?: () => void;
}

export function BankManager({ banks, track, onChange, onClose }: BankManagerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedBankId, setSelectedBankId] = useState<string | null>(banks[0]?.id ?? null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; messages: string[] } | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [moduleFilter, setModuleFilter] = useState<string>('ALL');

  // Draft question editor state
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [qDiff, setQDiff] = useState<Difficulty>('facil');
  const [qText, setQText] = useState('');
  const [qCode, setQCode] = useState('');
  const [qImage, setQImage] = useState('');
  const [qImageAlt, setQImageAlt] = useState('');
  const [qOptions, setQOptions] = useState<string[]>(['', '', '', '']);
  const [qCorrectIdx, setQCorrectIdx] = useState<number>(0);
  const [qExplanation, setQExplanation] = useState('');
  const [qHint, setQHint] = useState('');

  const selectedBank = banks.find((b) => b.id === selectedBankId) ?? banks[0] ?? null;

  const getBankWarning = (bank: ManagedBank): string | null => {
    const counts = countBankDifficulties(bank);
    if (counts.total < 4) {
      return `Solo ${counts.total} pregunta${counts.total === 1 ? '' : 's'}: se repetirán pronto.`;
    }
    if (track.type === 'fork' && counts.dificil < 2) {
      return 'Pocas preguntas difíciles para los Atajos de Riesgo.';
    }
    if (track.type === 'sectors' && counts.total < track.sectorHitsRequired + 1) {
      return `Conviene tener al menos ${track.sectorHitsRequired + 1} preguntas para este sector.`;
    }
    return null;
  };

  const resetQuestionForm = () => {
    setEditingQuestionId(null);
    setQDiff('facil');
    setQText('');
    setQCode('');
    setQImage('');
    setQImageAlt('');
    setQOptions(['', '', '', '']);
    setQCorrectIdx(0);
    setQExplanation('');
    setQHint('');
  };

  const handleLoadDemo = () => {
    const demo = buildDemoManagedBanks();
    const existingIds = new Set(banks.map((b) => b.id));
    const merged = [...banks];
    let added = 0;
    for (const d of demo) {
      if (!existingIds.has(d.id)) {
        merged.push(d);
        added++;
      } else {
        const idx = merged.findIndex((b) => b.id === d.id);
        merged[idx] = d;
      }
    }
    onChange(merged);
    if (!selectedBankId || !merged.some((b) => b.id === selectedBankId)) {
      setSelectedBankId(demo[0].id);
    }
    setFeedback({
      type: 'ok',
      messages: [
        added > 0
          ? `Se cargaron ${added} temas de demostración (6 preguntas cada uno: 2 F, 2 M, 2 D).`
          : 'Se restauraron los 3 temas de demostración.',
      ],
    });
  };

  const handleLoadIfct0209 = () => {
    const ifct = buildIfct0209ManagedBanks();
    const existingIds = new Set(banks.map((b) => b.id));
    const merged = [...banks];
    let added = 0;
    for (const item of ifct) {
      if (!existingIds.has(item.id)) {
        merged.push(item);
        added++;
      } else {
        const idx = merged.findIndex((b) => b.id === item.id);
        merged[idx] = item;
      }
    }
    onChange(merged);
    setSelectedBankId(ifct[0].id);
    setModuleFilter('ALL');
    setFeedback({
      type: 'ok',
      messages: [
        added > 0
          ? `Se cargaron ${added} bancos de IFCT0209 (12 preguntas por tema: 4 F, 4 M, 4 D).`
          : 'Se actualizaron los 9 bancos completos de IFCT0209 (108 preguntas).',
      ],
    });
  };

  const handleLoadIfct0210 = () => {
    const ifct = buildIfct0210ManagedBanks();
    const existingIds = new Set(banks.map((b) => b.id));
    const merged = [...banks];
    let added = 0;
    for (const item of ifct) {
      if (!existingIds.has(item.id)) {
        merged.push(item);
        added++;
      } else {
        const idx = merged.findIndex((b) => b.id === item.id);
        merged[idx] = item;
      }
    }
    onChange(merged);
    setSelectedBankId(ifct[0].id);
    setModuleFilter('ALL');
    setFeedback({
      type: 'ok',
      messages: [
        added > 0
          ? `Se cargaron ${added} bancos de IFCT0210 (12 preguntas por tema: 4 F, 4 M, 4 D).`
          : 'Se actualizaron los 12 bancos completos de IFCT0210 (144 preguntas).',
      ],
    });
  };

  const handleSelectOnlyBank = (id: string) => {
    onChange(banks.map((b) => ({ ...b, active: b.id === id })));
    const found = banks.find((b) => b.id === id);
    if (found) {
      setFeedback({
        type: 'ok',
        messages: [`Activado únicamente "${found.titulo}" para la próxima carrera.`],
      });
    }
  };

  const matchesModuleFilter = (b: ManagedBank, filter: string): boolean => {
    if (filter === 'ALL') return true;
    const upperId = b.id.toUpperCase();
    const upperTitle = b.titulo.toUpperCase();
    if (filter === 'IFCT0209') return upperId.startsWith('IFCT0209-');
    if (filter === 'IFCT0210') return upperId.startsWith('IFCT0210-');
    return upperTitle.includes(filter) || upperId.includes(filter.replace('_', ''));
  };

  const availableFilterPills = (() => {
    const pills: string[] = [];
    const has0209 = banks.some((b) => b.id.startsWith('ifct0209-'));
    const has0210 = banks.some((b) => b.id.startsWith('ifct0210-'));
    if (!has0209 && !has0210) return pills;
    pills.push('ALL');
    if (has0209) pills.push('IFCT0209');
    if (has0210) pills.push('IFCT0210');
    const candidates = [
      'UF0852', 'UF0853', 'UF0854', 'UF0855', 'MF0221',
      'UF1349', 'UF1350', 'UF1351', 'UF1352', 'UF1353', 'UF1354',
    ];
    for (const c of candidates) {
      if (banks.some((b) => matchesModuleFilter(b, c))) {
        pills.push(c);
      }
    }
    return pills;
  })();

  const handleApplyModuleFilter = (prefix: string) => {
    setModuleFilter(prefix);
    if (prefix === 'ALL') return;
    const next = banks.map((b) => ({
      ...b,
      active: matchesModuleFilter(b, prefix),
    }));
    onChange(next);
    const firstMatch = next.find((b) => matchesModuleFilter(b, prefix));
    if (firstMatch && (!selectedBankId || !next.some((b) => b.id === selectedBankId && matchesModuleFilter(b, prefix)))) {
      setSelectedBankId(firstMatch.id);
      resetQuestionForm();
    }
  };

  const visibleBanks =
    moduleFilter === 'ALL'
      ? banks
      : banks.filter((b) => matchesModuleFilter(b, moduleFilter));

  const handleImportFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const nextBanks = [...banks];
    const okMessages: string[] = [];
    const errMessages: string[] = [];

    for (const file of files) {
      try {
        const rawText = await file.text();
        const parsed = JSON.parse(rawText) as unknown;
        const result = validateQuestionBank(parsed);
        if (!result.ok || !result.bank) {
          errMessages.push(`${file.name}: ${result.errors.join(' ')}`);
          continue;
        }
        const validated = result.bank;
        const existingIdx = nextBanks.findIndex((b) => b.id === validated.id);
        const managed: ManagedBank = { ...validated, active: true, isDemo: false };
        if (existingIdx >= 0) {
          nextBanks[existingIdx] = managed;
          okMessages.push(`Actualizado "${validated.titulo}" (${validated.preguntas.length} preguntas).`);
        } else {
          nextBanks.push(managed);
          okMessages.push(`Importado "${validated.titulo}" (${validated.preguntas.length} preguntas).`);
        }
        setSelectedBankId(validated.id);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'JSON inválido.';
        errMessages.push(`${file.name}: Error de lectura (${msg}).`);
      }
    }

    onChange(nextBanks);
    if (errMessages.length > 0) {
      setFeedback({ type: 'error', messages: [...errMessages, ...okMessages] });
    } else {
      setFeedback({ type: 'ok', messages: okMessages });
    }

    e.target.value = '';
  };

  const handleCreateTopic = () => {
    const baseNum = banks.length + 1;
    let id = `tema-${baseNum}`;
    while (banks.some((b) => b.id === id)) {
      id = `tema-${Date.now().toString(36).slice(-4)}`;
    }
    const color = TOPIC_COLOR_PRESETS[banks.length % TOPIC_COLOR_PRESETS.length];
    const created: ManagedBank = {
      schemaVersion: '1.0',
      id,
      titulo: `Nuevo tema ${baseNum}`,
      descripcion: 'Tema personalizado',
      color,
      active: true,
      preguntas: [],
    };
    const next = [...banks, created];
    onChange(next);
    setSelectedBankId(created.id);
    resetQuestionForm();
    setFeedback({ type: 'ok', messages: [`Tema "${created.titulo}" creado. Añade preguntas abajo.`] });
  };

  const handleToggleActive = (id: string) => {
    onChange(banks.map((b) => (b.id === id ? { ...b, active: !b.active } : b)));
  };

  const handleDeleteBank = (id: string) => {
    const next = banks.filter((b) => b.id !== id);
    onChange(next);
    if (selectedBankId === id) {
      setSelectedBankId(next[0]?.id ?? null);
    }
    resetQuestionForm();
  };

  const handleUpdateBankMeta = (
    id: string,
    patch: Partial<Pick<ManagedBank, 'titulo' | 'descripcion' | 'color'>>
  ) => {
    onChange(
      banks.map((b) => {
        if (b.id !== id) return b;
        return { ...b, ...patch };
      })
    );
  };

  const handleEditQuestion = (q: Question) => {
    setEditingQuestionId(q.id);
    setQDiff(q.dificultad);
    setQText(q.enunciado);
    setQCode(q.codigo ?? '');
    setQImage(q.imagen ?? '');
    setQImageAlt(q.imagenAlt ?? '');
    const padded = [...q.opciones];
    while (padded.length < 4) padded.push('');
    setQOptions(padded.slice(0, 4));
    setQCorrectIdx(q.indiceCorrecta);
    setQExplanation(q.explicacion ?? '');
    setQHint(q.pista ?? '');
  };

  const handleSaveQuestion = () => {
    if (!selectedBank) return;
    const enunciado = qText.trim();
    if (!enunciado) {
      setFeedback({ type: 'error', messages: ['El enunciado de la pregunta no puede estar vacío.'] });
      return;
    }

    const imagenTrimmed = qImage.trim();
    if (imagenTrimmed && !isValidImageUrl(imagenTrimmed)) {
      setFeedback({
        type: 'error',
        messages: ['La URL de la imagen debe comenzar por https://, http://, ./, / o data:image/...'],
      });
      return;
    }

    // Keep non-empty options, maintaining correct index mapping
    const cleanedEntries = qOptions
      .map((texto, idx) => ({ texto: texto.trim(), isCorrect: idx === qCorrectIdx }))
      .filter((item) => item.texto.length > 0);

    if (cleanedEntries.length < 2) {
      setFeedback({ type: 'error', messages: ['Introduce al menos 2 opciones de respuesta con texto.'] });
      return;
    }

    const nextCorrectIdx = cleanedEntries.findIndex((item) => item.isCorrect);
    if (nextCorrectIdx < 0) {
      setFeedback({ type: 'error', messages: ['La opción marcada como correcta está vacía. Escríbela o marca otra.'] });
      return;
    }

    const newQuestion: Question = {
      id: editingQuestionId || `${slugifyId(selectedBank.id)}-${Date.now().toString(36)}`,
      dificultad: qDiff,
      enunciado,
      codigo: qCode.trim() ? qCode.replace(/\r\n/g, '\n').trimEnd() : undefined,
      imagen: imagenTrimmed || undefined,
      imagenAlt: imagenTrimmed && qImageAlt.trim() ? qImageAlt.trim() : undefined,
      opciones: cleanedEntries.map((item) => item.texto),
      indiceCorrecta: nextCorrectIdx,
      explicacion: qExplanation.trim() || undefined,
      pista: qHint.trim() || undefined,
    };

    const nextBanks = banks.map((b) => {
      if (b.id !== selectedBank.id) return b;
      const preguntas = editingQuestionId
        ? b.preguntas.map((q) => (q.id === editingQuestionId ? newQuestion : q))
        : [...b.preguntas, newQuestion];
      return { ...b, preguntas };
    });

    onChange(nextBanks);
    setFeedback({
      type: 'ok',
      messages: [editingQuestionId ? 'Pregunta actualizada.' : 'Pregunta añadida al tema.'],
    });
    resetQuestionForm();
  };

  const handleDeleteQuestion = (qId: string) => {
    if (!selectedBank) return;
    onChange(
      banks.map((b) =>
        b.id === selectedBank.id
          ? { ...b, preguntas: b.preguntas.filter((q) => q.id !== qId) }
          : b
      )
    );
    if (editingQuestionId === qId) resetQuestionForm();
  };

  const handleMoveQuestion = (qIndex: number, dir: -1 | 1) => {
    if (!selectedBank) return;
    const target = qIndex + dir;
    if (target < 0 || target >= selectedBank.preguntas.length) return;
    onChange(
      banks.map((b) => {
        if (b.id !== selectedBank.id) return b;
        const arr = [...b.preguntas];
        [arr[qIndex], arr[target]] = [arr[target], arr[qIndex]];
        return { ...b, preguntas: arr };
      })
    );
  };

  const handleExportSingle = (bank: ManagedBank) => {
    const clean = stripBankForExport(bank);
    triggerFileDownload(
      `${slugifyId(bank.id)}.json`,
      JSON.stringify(clean, null, 2),
      'application/json'
    );
  };

  const handleExportAllSeparate = () => {
    banks.forEach((bank, idx) => {
      window.setTimeout(() => {
        handleExportSingle(bank);
      }, idx * 200);
    });
    setFeedback({
      type: 'ok',
      messages: [`Descargando ${banks.length} archivo${banks.length === 1 ? '' : 's'} JSON separados.`],
    });
  };

  const handleDownloadTemplate = () => {
    triggerFileDownload(
      'plantilla-tema-ghostquiz.json',
      JSON.stringify(BLANK_TEMPLATE_BANK, null, 2),
      'application/json'
    );
  };

  const handleClearAll = () => {
    onChange([]);
    setSelectedBankId(null);
    setConfirmClearAll(false);
    resetQuestionForm();
    setFeedback({ type: 'ok', messages: ['Se limpiaron todos los temas guardados en este navegador.'] });
  };

  return (
    <div className="gq-card border gq-divider rounded-2xl overflow-hidden flex flex-col max-h-[82vh]">
      {/* Toolbar */}
      <div className="px-5 py-4 border-b gq-divider space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold gq-text">Bancos de preguntas por tema</h2>
            <p className="text-xs gq-muted">
              Formato JSON modular v1.0 · Guardado únicamente en el navegador del profesor
            </p>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar gestor de bancos"
              className="p-2 gq-muted hover:opacity-80 rounded-lg hover:opacity-85 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            multiple
            className="hidden"
            onChange={handleImportFiles}
          />
          <button
            type="button"
            onClick={handleLoadIfct0209}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-[#090d16] bg-cyan-400 hover:bg-cyan-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            IFCT0209 (9 temas · 108)
          </button>
          <button
            type="button"
            onClick={handleLoadIfct0210}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-[#090d16] bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            IFCT0210 (12 temas · 144)
          </button>
          <button
            type="button"
            onClick={handleLoadDemo}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold gq-accent-text gq-accent-soft hover:opacity-90 border rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            Demo (3 temas)
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold gq-text gq-btn-secondary border rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Importar JSON
          </button>
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium gq-muted hover:opacity-80 gq-card-subtle hover:opacity-85 border gq-divider rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileJson className="w-3.5 h-3.5" aria-hidden="true" />
            Plantilla
          </button>
          {banks.length > 0 && (
            <button
              type="button"
              onClick={handleExportAllSeparate}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium gq-muted hover:opacity-80 gq-card-subtle hover:opacity-85 border gq-divider rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Exportar todos
            </button>
          )}
        </div>
      </div>

      {/* Feedback bar */}
      {feedback && (
        <div
          className={`px-5 py-2.5 text-xs border-b flex items-start justify-between gap-3 ${
            feedback.type === 'ok'
              ? 'bg-emerald-100 dark:bg-emerald-950/40 border-emerald-500/50 text-emerald-900 dark:text-emerald-300'
              : 'bg-red-100 dark:bg-red-950/40 border-red-400 dark:border-red-900/60 text-red-900 dark:text-red-800 dark:text-red-300'
          }`}
        >
          <div className="space-y-0.5">
            {feedback.messages.map((m, i) => (
              <div key={i}>{m}</div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Ocultar aviso"
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Split Layout: Topic list | Editor */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
        {/* Left Topic List */}
        <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r gq-divider flex flex-col min-h-0 max-h-[260px] lg:max-h-none">
          <div className="p-3 border-b gq-divider flex items-center justify-between gap-2">
            <span className="text-xs font-mono gq-muted tabular-nums">
              {banks.length} TEMA{banks.length === 1 ? '' : 'S'} · {banks.filter((b) => b.active).length} ACTIVO{banks.filter((b) => b.active).length === 1 ? '' : 'S'}
            </span>
            <button
              type="button"
              onClick={handleCreateTopic}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold gq-accent-text hover:opacity-80 hover:opacity-85 rounded-md transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Nuevo tema
            </button>
          </div>

          {availableFilterPills.length > 0 && (
            <div className="px-3 py-2 border-b gq-divider flex flex-wrap gap-1">
              {availableFilterPills.map((mod) => (
                <button
                  key={mod}
                  type="button"
                  onClick={() => handleApplyModuleFilter(mod)}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold border cursor-pointer transition-colors ${
                    moduleFilter === mod
                      ? mod === 'IFCT0210'
                        ? 'bg-emerald-100 dark:bg-emerald-950 border-emerald-600 dark:border-emerald-400 text-emerald-900 dark:text-emerald-300'
                        : 'gq-accent-soft border-2 font-bold'
                      : 'gq-card-subtle gq-divider gq-muted hover:opacity-80'
                  }`}
                >
                  {mod === 'ALL' ? 'Todos' : mod}
                </button>
              ))}
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {visibleBanks.length === 0 ? (
              <div className="py-8 px-4 text-center space-y-2">
                <p className="text-sm gq-muted">
                  {banks.length === 0 ? 'No hay bancos cargados todavía.' : 'No hay temas en este filtro.'}
                </p>
                <p className="text-xs gq-subtle">
                  {banks.length === 0
                    ? 'Carga IFCT0209, IFCT0210, el banco demo o importa archivos .json.'
                    : 'Pulsa "Todos" para volver a ver la lista completa.'}
                </p>
              </div>
            ) : (
              visibleBanks.map((bank) => {
                const counts = countBankDifficulties(bank);
                const isSelected = selectedBank?.id === bank.id;
                const warning = getBankWarning(bank);
                return (
                  <div
                    key={bank.id}
                    className={`rounded-xl border p-3 transition-colors ${
                      isSelected
                        ? 'gq-accent-soft border-cyan-500/50'
                        : 'gq-card-subtle gq-divider hover:border-cyan-400/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBankId(bank.id);
                          resetQuestionForm();
                        }}
                        className="text-left flex-1 min-w-0 cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: bank.color }}
                            aria-hidden="true"
                          />
                          <span className="text-sm font-semibold gq-text truncate">
                            {bank.titulo}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-xs font-mono gq-muted tabular-nums">
                          <span>F: {counts.facil}</span>
                          <span aria-hidden="true">·</span>
                          <span>M: {counts.media}</span>
                          <span aria-hidden="true">·</span>
                          <span>D: {counts.dificil}</span>
                          <span aria-hidden="true">·</span>
                          <span className="gq-muted">{counts.total} total</span>
                        </div>
                      </button>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(bank.id)}
                          aria-label={bank.active ? `Desactivar ${bank.titulo}` : `Activar ${bank.titulo}`}
                          className={`px-2 py-0.5 rounded text-[11px] font-mono font-semibold border transition-colors cursor-pointer ${
                            bank.active
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 border-emerald-500/60 text-emerald-900 dark:text-emerald-300'
                              : 'gq-card-subtle gq-divider gq-subtle hover:opacity-80'
                          }`}
                        >
                          {bank.active ? 'Activo' : 'Off'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSelectOnlyBank(bank.id)}
                          className="text-[10px] font-mono gq-accent-text opacity-85 hover:opacity-80 cursor-pointer"
                        >
                          Solo este
                        </button>
                      </div>
                    </div>
                    {warning && (
                      <div className="mt-2 flex items-center gap-1.5 text-[11px] gq-amber-text">
                        <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>{warning}</span>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {banks.length > 0 && (
            <div className="p-3 border-t gq-divider">
              {!confirmClearAll ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="w-full py-1.5 text-xs gq-muted hover:text-red-400 transition-colors cursor-pointer"
                >
                  Limpiar todos los temas guardados
                </button>
              ) : (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-red-800 dark:text-red-300">¿Borrar todo?</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(false)}
                      className="px-2 py-1 rounded gq-btn-secondary gq-muted cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleClearAll}
                      className="px-2 py-1 rounded bg-red-600 text-white font-semibold cursor-pointer"
                    >
                      Confirmar
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </aside>

        {/* Right Topic Editor */}
        <section className="lg:col-span-8 overflow-y-auto p-5 space-y-6">
          {!selectedBank ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16 space-y-3">
              <FileJson className="w-10 h-10 gq-subtle" aria-hidden="true" />
              <p className="text-sm gq-muted">
                Selecciona un tema de la izquierda o crea uno nuevo para editar sus preguntas.
              </p>
            </div>
          ) : (
            <>
              {/* Topic metadata */}
              <div className="space-y-3 pb-5 border-b gq-divider">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-mono gq-subtle">ID: {selectedBank.id}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleExportSingle(selectedBank)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium gq-text gq-btn-secondary border rounded-md cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      Exportar tema .json
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteBank(selectedBank.id)}
                      aria-label={`Eliminar tema ${selectedBank.titulo}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-800 dark:text-red-300 hover:text-red-900 dark:text-red-200 bg-red-100 dark:bg-red-950/40 hover:bg-red-200 dark:hover:bg-red-900/50 border border-red-400 dark:border-red-900/50 rounded-md cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Eliminar tema
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs gq-muted mb-1">Título del tema</label>
                    <input
                      type="text"
                      value={selectedBank.titulo}
                      onChange={(e) => handleUpdateBankMeta(selectedBank.id, { titulo: e.target.value })}
                      className="w-full px-3 py-2 text-sm gq-card-subtle border gq-divider rounded-lg gq-text focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs gq-muted mb-1">Color del sector</label>
                    <div className="flex items-center gap-2 py-1.5">
                      {TOPIC_COLOR_PRESETS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => handleUpdateBankMeta(selectedBank.id, { color: c })}
                          aria-label={`Color ${c}`}
                          className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                            selectedBank.color === c ? 'ring-2 ring-cyan-500 dark:ring-white scale-110' : 'opacity-70 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block text-xs gq-muted mb-1">Descripción</label>
                  <input
                    type="text"
                    value={selectedBank.descripcion}
                    onChange={(e) => handleUpdateBankMeta(selectedBank.id, { descripcion: e.target.value })}
                    className="w-full px-3 py-2 text-sm gq-card-subtle border gq-divider rounded-lg gq-text focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              {/* Add / Edit Question Form */}
              <div className="space-y-3 gq-card-subtle border gq-divider rounded-xl p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold gq-text">
                    {editingQuestionId ? 'Editar pregunta' : 'Añadir pregunta'}
                  </h3>
                  {editingQuestionId && (
                    <button
                      type="button"
                      onClick={resetQuestionForm}
                      className="text-xs gq-muted hover:opacity-80 cursor-pointer"
                    >
                      Cancelar edición
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs gq-muted mr-1">Dificultad:</span>
                  {(['facil', 'media', 'dificil'] as Difficulty[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setQDiff(d)}
                      className={`px-3 py-1 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                        qDiff === d
                          ? d === 'facil'
                            ? 'bg-emerald-100 dark:bg-emerald-950 border-emerald-600 dark:border-emerald-500 text-emerald-900 dark:text-emerald-300'
                            : d === 'media'
                            ? 'bg-cyan-950 border-cyan-500 gq-accent-text'
                            : 'bg-amber-100 dark:bg-amber-950 border-amber-600 dark:border-amber-500 text-amber-950 dark:text-amber-300'
                          : 'gq-card-subtle gq-divider gq-muted hover:opacity-80'
                      }`}
                    >
                      {difficultyLabel(d)}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="block text-xs gq-muted mb-1">Enunciado</label>
                  <textarea
                    rows={2}
                    value={qText}
                    onChange={(e) => setQText(e.target.value)}
                    placeholder="Escribe la pregunta..."
                    className="w-full px-3 py-2 text-sm gq-card border gq-divider rounded-lg gq-text focus:outline-none focus:border-cyan-400 resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs gq-muted mb-1">
                    Bloque de código o comando (opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={qCode}
                    onChange={(e) => setQCode(e.target.value)}
                    placeholder="Ej. ip route show  o  ping -c 4 8.8.8.8"
                    className="w-full px-3 py-2 text-xs font-mono gq-code-block border gq-divider rounded-lg  placeholder:opacity-60 focus:outline-none focus:border-cyan-400 resize-y"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs gq-muted mb-1">
                      URL de imagen de apoyo (opcional)
                    </label>
                    <input
                      type="url"
                      value={qImage}
                      onChange={(e) => setQImage(e.target.value)}
                      placeholder="https://... o data:image/..."
                      className="w-full px-3 py-1.5 text-xs gq-card border gq-divider rounded-lg gq-text focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs gq-muted mb-1">
                      Descripción accesible (alt)
                    </label>
                    <input
                      type="text"
                      value={qImageAlt}
                      onChange={(e) => setQImageAlt(e.target.value)}
                      placeholder="Ej. Diagrama de red LAN con router"
                      className="w-full px-3 py-1.5 text-xs gq-card border gq-divider rounded-lg gq-text focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                </div>

                {qImage.trim() && isValidImageUrl(qImage.trim()) && (
                  <div className="max-w-xs">
                    <QuestionImage imagen={qImage.trim()} imagenAlt={qImageAlt.trim() || 'Vista previa'} compact />
                  </div>
                )}

                <div className="space-y-2">
                  <label className="block text-xs gq-muted">
                    Opciones (mínimo 2, máximo 4 — marca la correcta)
                  </label>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {qOptions.map((val, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setQCorrectIdx(idx)}
                          aria-label={`Marcar opción ${idx + 1} como correcta`}
                          className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 border transition-colors cursor-pointer ${
                            qCorrectIdx === idx
                              ? 'bg-emerald-500 border-emerald-400 text-[#090d16]'
                              : 'gq-card-subtle gq-divider gq-subtle hover:border-slate-500'
                          }`}
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <input
                          type="text"
                          value={val}
                          onChange={(e) => {
                            const next = [...qOptions];
                            next[idx] = e.target.value;
                            setQOptions(next);
                          }}
                          placeholder={`Opción ${idx + 1}${idx >= 2 ? ' (opcional)' : ''}`}
                          className="flex-1 min-w-0 px-3 py-1.5 text-sm gq-card border gq-divider rounded-lg gq-text focus:outline-none focus:border-cyan-400"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={qExplanation}
                    onChange={(e) => setQExplanation(e.target.value)}
                    placeholder="Explicación tras acertar (opcional)"
                    className="px-3 py-1.5 text-xs gq-card border gq-divider rounded-lg gq-text focus:outline-none focus:border-cyan-400"
                  />
                  <input
                    type="text"
                    value={qHint}
                    onChange={(e) => setQHint(e.target.value)}
                    placeholder="Pista opcional (+2s de espera)"
                    className="px-3 py-1.5 text-xs gq-card border gq-divider rounded-lg gq-text focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveQuestion}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#090d16] bg-cyan-400 hover:bg-cyan-300 rounded-lg transition-colors cursor-pointer"
                  >
                    {editingQuestionId ? 'Guardar cambios' : 'Añadir pregunta'}
                  </button>
                </div>
              </div>

              {/* Existing Questions List */}
              <div className="space-y-2">
                <h3 className="text-xs font-mono gq-muted tabular-nums">
                  PREGUNTAS DEL TEMA ({selectedBank.preguntas.length})
                </h3>
                {selectedBank.preguntas.length === 0 ? (
                  <p className="text-xs gq-subtle py-4">Este tema aún no tiene preguntas.</p>
                ) : (
                  selectedBank.preguntas.map((q, idx) => (
                    <div
                      key={q.id}
                      className="flex items-start justify-between gap-3 p-3 rounded-lg gq-card-subtle border gq-divider"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono gq-subtle tabular-nums">#{idx + 1}</span>
                          <span
                            className={`font-mono font-semibold ${
                              q.dificultad === 'facil'
                                ? 'gq-emerald-text'
                                : q.dificultad === 'media'
                                ? 'gq-accent-text'
                                : 'gq-amber-text'
                            }`}
                          >
                            {difficultyLabel(q.dificultad)}
                          </span>
                          {q.pista && <span className="gq-subtle">· Con pista</span>}
                          {q.codigo && <span className="gq-accent-text">· Con código</span>}
                          {q.imagen && <span className="gq-emerald-text">· Con imagen</span>}
                        </div>
                        <p className="text-sm gq-text leading-snug">{q.enunciado}</p>
                        {q.codigo && <QuestionCodeBlock codigo={q.codigo} compact />}
                        {q.imagen && <div className="max-w-xs pt-1"><QuestionImage imagen={q.imagen} imagenAlt={q.imagenAlt} compact /></div>}
                        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs gq-muted">
                          {q.opciones.map((op, opIdx) => (
                            <span
                              key={opIdx}
                              className={opIdx === q.indiceCorrecta ? 'gq-emerald-text font-semibold' : ''}
                            >
                              {opIdx === q.indiceCorrecta ? '✓ ' : ''}
                              {op}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleMoveQuestion(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Subir pregunta"
                          className="p-1.5 gq-muted hover:opacity-80 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveQuestion(idx, 1)}
                          disabled={idx === selectedBank.preguntas.length - 1}
                          aria-label="Bajar pregunta"
                          className="p-1.5 gq-muted hover:opacity-80 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEditQuestion(q)}
                          className="px-2 py-1 text-xs gq-accent-text hover:opacity-85 rounded cursor-pointer"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteQuestion(q.id)}
                          aria-label={`Borrar pregunta ${idx + 1}`}
                          className="p-1.5 gq-subtle hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
