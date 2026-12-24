export const SAKALA_APP_LOGO_SRC = '/android-chrome-192x192.png?v=6';

export interface SakalaMonogramMarkProps {
  size?: number;
  className?: string;
  priority?: boolean;
}

/**
 * Brand Emblem: Uses the official TOKO SAKALA badge asset.
 */
export function SakalaMonogramMark({
  size = 40,
  className = '',
  priority = false,
}: SakalaMonogramMarkProps) {
  return (
    <img
      src={SAKALA_APP_LOGO_SRC}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      loading="eager"
      decoding="async"
      fetchPriority={priority ? 'high' : undefined}
      className={`sakala-logo-img ${className}`.trim()}
    />
  );
}

export interface SakalaBrandLogoProps {
  variant?: 'horizontal' | 'compact';
  size?: 'sm' | 'md' | 'lg';
  subtitle?: string;
  showIcon?: boolean;
  className?: string;
}

/**
 * Modern Brand Lockup: Official TOKO SAKALA Emblem +
 * Clean Wordmark colored from active theme tokens.
 */
export function SakalaBrandLogo({
  variant = 'horizontal',
  size = 'md',
  subtitle,
  showIcon = true,
  className = '',
}: SakalaBrandLogoProps) {
  const iconSize = size === 'sm' ? 32 : size === 'lg' ? 44 : 38;

  return (
    <div
      className={`sakala-brand-lockup sakala-emblem is-${variant} is-${size} ${showIcon ? '' : 'is-wordmark-only'} ${className}`.trim()}
    >
      {showIcon && (
        <SakalaMonogramMark size={iconSize} className="sakala-brand-mascot sakala-emblem-crest" />
      )}
      <div className="sakala-brand-wordmark">
        <span className="sakala-brand-kicker">TOKO</span>
        <span className="sakala-brand-title">SAKALA</span>
        {subtitle && <span className="sakala-brand-sub">{subtitle}</span>}
      </div>
    </div>
  );
}
