export const SITE_URL = 'https://www.unfantasmaenelsistema.com/';
export const REPO_URL = 'https://github.com/unfantasmaenelsistema/GhostQuiz';

export function BrandLogo({ className = '' }: { className?: string }) {
  return <img src={`${import.meta.env.BASE_URL}logo.png`} alt="" className={`w-auto shrink-0 ${className}`} />;
}
