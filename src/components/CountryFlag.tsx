import { findCountryByCode } from '../data/countries';

export type CountryFlagSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_MAP: Record<CountryFlagSize, { width: number; height: number }> = {
  xs: { width: 16, height: 12 },
  sm: { width: 20, height: 15 },
  md: { width: 24, height: 18 },
  lg: { width: 28, height: 21 },
  xl: { width: 32, height: 24 },
};

export function CountryFlag({
  code,
  size = 'md',
  className = '',
}: {
  code?: string | null;
  size?: CountryFlagSize;
  className?: string;
}) {
  const clean = (code ?? '').trim().toLowerCase();
  const isIso2 = /^[a-z]{2}$/.test(clean);

  if (!isIso2) {
    return (
      <span
        role="img"
        aria-label="Global"
        className={`inline-flex items-center justify-center shrink-0 leading-none ${className}`}
      >
        🌍
      </span>
    );
  }

  const country = findCountryByCode(clean);
  const dims = SIZE_MAP[size];

  return (
    <span
      role="img"
      aria-label={country.name}
      title={country.name}
      style={{
        width: dims.width,
        height: dims.height,
        backgroundSize: 'cover',
      }}
      className={`fi fi-${clean} inline-block shrink-0 rounded-[3px] shadow-sm ring-1 ring-black/15 align-middle ${className}`}
    />
  );
}
