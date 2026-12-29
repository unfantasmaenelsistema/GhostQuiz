import { useEffect, useState } from 'react';
import { Users, GraduationCap, ArrowRight } from 'lucide-react';
import { BrandLogo, REPO_URL, SITE_URL } from './components/Brand';
import { HostView } from './components/HostView';
import { StudentView } from './components/StudentView';
import { ThemeSwitcher } from './components/ThemeSwitcher';
import { readRoomCodeFromUrl } from './utils/validation';
import { loadStudentSession } from './network/peerClient';
import { applyTheme, loadSavedTheme, type AppTheme } from './utils/theme';

type AppRole = 'home' | 'host' | 'student';

export default function App() {
  const [urlRoomCode] = useState(() => readRoomCodeFromUrl());
  const [theme, setTheme] = useState<AppTheme>(() => loadSavedTheme());
  const [role, setRole] = useState<AppRole>(() => {
    const codeFromUrl = readRoomCodeFromUrl();
    if (codeFromUrl) return 'student';
    const session = loadStudentSession();
    if (session) return 'student';
    return 'home';
  });

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    document.body.dataset.state = role;
  }, [role]);

  if (role === 'host') {
    return (
      <HostView
        onBackHome={() => setRole('home')}
        theme={theme}
        onThemeChange={setTheme}
      />
    );
  }

  if (role === 'student') {
    return (
      <StudentView
        initialRoomCode={urlRoomCode}
        onBackHome={() => setRole('home')}
        theme={theme}
        onThemeChange={setTheme}
      />
    );
  }

  return (
    <div className="gq-page min-h-screen flex flex-col transition-colors">
      <div className="w-full max-w-5xl mx-auto px-5 pt-5 flex items-center justify-between gap-3">
        <a href={SITE_URL} target="_blank" rel="noopener" className="text-sm font-semibold gq-muted hover:opacity-80">
          Un Fantasma en el Sistema
        </a>
        <ThemeSwitcher theme={theme} onChange={setTheme} />
      </div>

      <main className="flex-1 w-full max-w-5xl mx-auto px-5 py-10 sm:py-14 flex flex-col justify-center gap-12">
        {/* Hero Brand Lockup */}
        <section className="space-y-4 text-center max-w-2xl mx-auto">
          <BrandLogo className="h-24 mx-auto" />
          <h1
            className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight gq-text"
            style={{ textWrap: 'balance' }}
          >
            GhostQuiz
          </h1>
          <p className="text-base sm:text-lg gq-muted leading-relaxed">
            Carreras multijugador de preguntas en tiempo real para el aula. Conexión directa entre navegadores, sin cuentas ni servidor propio, y 4 recorridos distintos hacia la meta.
          </p>
        </section>

        {/* Two Clear Primary Role Cards */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          <button
            type="button"
            onClick={() => setRole('host')}
            className="gq-card gq-card-hover group text-left border rounded-2xl p-7 sm:p-8 flex flex-col justify-between gap-6 transition-colors cursor-pointer"
          >
            <div className="space-y-4">
              <div className="gq-accent-soft w-12 h-12 rounded-xl border flex items-center justify-center">
                <GraduationCap className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="space-y-2">
                <h2 className="font-display text-2xl font-bold gq-text">
                  Crear sala — Profesor
                </h2>
                <p className="text-sm gq-muted leading-relaxed">
                  Proyecta el mapa a pantalla completa, elige el recorrido, activa escudos de racha y repasa al final las preguntas más falladas.
                </p>
              </div>
            </div>
            <div className="inline-flex items-center gap-2 text-sm font-semibold gq-accent-text group-hover:translate-x-1 transition-transform">
              <span>Abrir sala del profesor</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setRole('student')}
            className="gq-card gq-card-hover group text-left border rounded-2xl p-7 sm:p-8 flex flex-col justify-between gap-6 transition-colors cursor-pointer"
          >
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center">
                <Users className="w-6 h-6 gq-emerald-text" aria-hidden="true" />
              </div>
              <div className="space-y-2">
                <h2 className="font-display text-2xl font-bold gq-text">
                  Unirme — Alumno
                </h2>
                <p className="text-sm gq-muted leading-relaxed">
                  Introduce el código de 6 letras o escanea el QR, elige tu avatar y color, y compite respondiendo desde tu navegador.
                </p>
              </div>
            </div>
            <div className="inline-flex items-center gap-2 text-sm font-semibold gq-emerald-text group-hover:translate-x-1 transition-transform">
              <span>Entrar con código de sala</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </div>
          </button>
        </section>

        {/* Quiet Feature Strip */}
        <p className="text-center text-xs font-mono gq-subtle flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          <span>Sprint lineal</span>
          <span aria-hidden="true">·</span>
          <span>Bifurcación Segura/Riesgo</span>
          <span aria-hidden="true">·</span>
          <span>Mapa de Sectores</span>
          <span aria-hidden="true">·</span>
          <span>Ascenso con Checkpoints</span>
        </p>
      </main>

      <footer className="border-t gq-divider px-6 py-5 text-center text-xs gq-muted">
        GhostQuiz es un proyecto de{' '}
        <a href={SITE_URL} target="_blank" rel="noopener" className="font-medium gq-accent-text underline-offset-4 hover:underline">
          Un Fantasma en el Sistema
        </a>
        {' · '}
        <a href={REPO_URL} target="_blank" rel="noopener" className="underline-offset-4 hover:underline">
          Código en GitHub
        </a>
      </footer>
    </div>
  );
}
