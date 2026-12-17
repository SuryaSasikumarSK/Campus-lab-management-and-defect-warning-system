/** College logo placeholder - replace client/public/logo.svg with your own crest. */
export function LogoMark({ className = 'h-10 w-10' }) {
  return <img src="/logo.svg" alt="College logo" className={className} />;
}

export function Brand({ light = false, compact = false }) {
  return (
    <div className="flex items-center gap-3">
      <LogoMark className="h-10 w-10 shrink-0" />
      {!compact && (
        <div className="leading-tight">
          <p className={`font-display text-[15px] font-semibold ${light ? 'text-white' : 'text-navy-900'}`}>Campus Lab</p>
          <p className={`text-[11px] font-medium tracking-wide ${light ? 'text-teal-300' : 'text-teal-700'}`}>Booking &amp; Defect Warning</p>
        </div>
      )}
    </div>
  );
}
