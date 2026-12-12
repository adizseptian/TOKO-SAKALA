export const SAKALA_APP_LOGO_SRC = '/assets/aistudio/Gemini_Generated_Image_u7d4sau7d4sau7d4_b3fd4ea3.jpeg';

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
  className?: string;
}

/**
 * Modern Brand Lockup: Circular TOKO SAKALA Emblem +
 * Clean Wordmark colored from active theme tokens.
 */
export function SakalaBrandLogo({
  variant = 'horizontal',
  size = 'md',
  subtitle,
  className = '',
}: SakalaBrandLogoProps) {
  const iconSize = size === 'sm' ? 36 : size === 'lg' ? 48 : 42;

  return (
    <div className={`sakala-brand-lockup sakala-emblem is-${variant} is-${size} ${className}`.trim()}>
      <SakalaMonogramMark size={iconSize} className="sakala-brand-mascot sakala-emblem-crest" />
      <span className="sakala-emblem-divider" aria-hidden="true" />
      <div className="sakala-brand-wordmark">
        <span className="sakala-brand-kicker-row">
          <span className="sakala-brand-kicker">TOKO</span>
          <span className="sakala-brand-rule" aria-hidden="true" />
        </span>
        <span className="sakala-brand-title">SAKALA</span>
        {subtitle && <span className="sakala-brand-sub">{subtitle}</span>}
      </div>
    </div>
  );
}
