export function StudioAtmosphere() {
  return (
    <div className="studio-atmosphere print:hidden" aria-hidden="true">
      <span className="studio-orb studio-orb-sage" />
      <span className="studio-orb studio-orb-gold" />
      <span className="studio-orb studio-orb-ink" />
      <span className="studio-grid" />

      <svg className="studio-float studio-float-plan" viewBox="0 0 280 220" fill="none">
        <rect x="18" y="16" width="244" height="188" rx="2" stroke="currentColor" strokeWidth="1.2" />
        <path d="M18 78h108M126 16v188M126 132h136M188 78v54" stroke="currentColor" strokeWidth="1" />
        <circle cx="72" cy="47" r="10" stroke="currentColor" strokeWidth="1" />
        <path d="M46 168h36M64 150v36" stroke="currentColor" strokeWidth="1" />
      </svg>

      <svg className="studio-float studio-float-arch" viewBox="0 0 220 260" fill="none">
        <path d="M28 230V92c0-46 36-78 82-78s82 32 82 78v138" stroke="currentColor" strokeWidth="1.2" />
        <path d="M28 230h164M58 230V118M162 230V118" stroke="currentColor" strokeWidth="1" />
        <path d="M78 230v-46c0-18 14-32 32-32s32 14 32 32v46" stroke="currentColor" strokeWidth="1" />
      </svg>

      <svg className="studio-float studio-float-compass" viewBox="0 0 160 160" fill="none">
        <circle cx="80" cy="80" r="62" stroke="currentColor" strokeWidth="1" />
        <circle cx="80" cy="80" r="38" stroke="currentColor" strokeWidth="1" />
        <path d="M80 14v132M14 80h132M33 33l94 94M127 33 33 127" stroke="currentColor" strokeWidth="0.8" />
        <path d="M80 28 92 80 80 68 68 80Z" fill="currentColor" opacity="0.35" />
      </svg>

      <svg className="studio-float studio-float-section" viewBox="0 0 240 120" fill="none">
        <path d="M12 96 70 28l48 40 36-22 74 50" stroke="currentColor" strokeWidth="1.2" />
        <path d="M12 96h216" stroke="currentColor" strokeWidth="1" />
        <path d="M70 28v68M118 68v28M154 46v50" stroke="currentColor" strokeWidth="0.8" strokeDasharray="3 4" />
      </svg>
    </div>
  );
}
