export interface CountryInfo {
  code: string;
  name: string;
  flag: string;
  dialCode?: string;
}

export function countryFlagEmoji(isoCode: string): string {
  const code = isoCode.trim().toUpperCase();
  if (code.length !== 2) return '🌍';
  const base = 0x1f1e6;
  const first = code.charCodeAt(0) - 65 + base;
  const second = code.charCodeAt(1) - 65 + base;
  return String.fromCodePoint(first, second);
}

const RAW_COUNTRIES: Array<{ code: string; name: string }> = [
  { code: 'BR', name: 'Brasil' },
  { code: 'PT', name: 'Portugal' },
  { code: 'AO', name: 'Angola' },
  { code: 'MZ', name: 'Moçambique' },
  { code: 'CV', name: 'Cabo Verde' },
  { code: 'GW', name: 'Guiné-Bissau' },
  { code: 'ST', name: 'São Tomé e Príncipe' },
  { code: 'TL', name: 'Timor-Leste' },
  { code: 'US', name: 'Estados Unidos' },
  { code: 'AR', name: 'Argentina' },
  { code: 'UY', name: 'Uruguai' },
  { code: 'PY', name: 'Paraguai' },
  { code: 'CL', name: 'Chile' },
  { code: 'CO', name: 'Colômbia' },
  { code: 'PE', name: 'Peru' },
  { code: 'EC', name: 'Equador' },
  { code: 'VE', name: 'Venezuela' },
  { code: 'BO', name: 'Bolívia' },
  { code: 'MX', name: 'México' },
  { code: 'CA', name: 'Canadá' },
  { code: 'ES', name: 'Espanha' },
  { code: 'FR', name: 'França' },
  { code: 'DE', name: 'Alemanha' },
  { code: 'IT', name: 'Itália' },
  { code: 'GB', name: 'Reino Unido' },
  { code: 'NL', name: 'Países Baixos' },
  { code: 'BE', name: 'Bélgica' },
  { code: 'CH', name: 'Suíça' },
  { code: 'AT', name: 'Áustria' },
  { code: 'SE', name: 'Suécia' },
  { code: 'NO', name: 'Noruega' },
  { code: 'DK', name: 'Dinamarca' },
  { code: 'FI', name: 'Finlândia' },
  { code: 'PL', name: 'Polônia' },
  { code: 'CZ', name: 'República Tcheca' },
  { code: 'HU', name: 'Hungria' },
  { code: 'RO', name: 'Romênia' },
  { code: 'GR', name: 'Grécia' },
  { code: 'TR', name: 'Turquia' },
  { code: 'UA', name: 'Ucrânia' },
  { code: 'RU', name: 'Rússia' },
  { code: 'IN', name: 'Índia' },
  { code: 'CN', name: 'China' },
  { code: 'JP', name: 'Japão' },
  { code: 'KR', name: 'Coreia do Sul' },
  { code: 'AU', name: 'Austrália' },
  { code: 'NZ', name: 'Nova Zelândia' },
  { code: 'ZA', name: 'África do Sul' },
  { code: 'NG', name: 'Nigéria' },
  { code: 'EG', name: 'Egito' },
  { code: 'MA', name: 'Marrocos' },
  { code: 'DZ', name: 'Argélia' },
  { code: 'TN', name: 'Tunísia' },
  { code: 'SN', name: 'Senegal' },
  { code: 'CI', name: 'Costa do Marfim' },
  { code: 'CM', name: 'Camarões' },
  { code: 'GH', name: 'Gana' },
  { code: 'KE', name: 'Quênia' },
  { code: 'AE', name: 'Emirados Árabes Unidos' },
  { code: 'SA', name: 'Arábia Saudita' },
  { code: 'IL', name: 'Israel' },
  { code: 'ID', name: 'Indonésia' },
  { code: 'PH', name: 'Filipinas' },
  { code: 'TH', name: 'Tailândia' },
  { code: 'VN', name: 'Vietnã' },
  { code: 'MY', name: 'Malásia' },
  { code: 'SG', name: 'Singapura' },
  { code: 'PK', name: 'Paquistão' },
  { code: 'BD', name: 'Bangladesh' },
  { code: 'UZ', name: 'Uzbequistão' },
  { code: 'KZ', name: 'Cazaquistão' },
  { code: 'AM', name: 'Armênia' },
  { code: 'AZ', name: 'Azerbaijão' },
  { code: 'GE', name: 'Geórgia' },
  { code: 'IE', name: 'Irlanda' },
  { code: 'IS', name: 'Islândia' },
  { code: 'HR', name: 'Croácia' },
  { code: 'RS', name: 'Sérvia' },
  { code: 'BG', name: 'Bulgária' },
  { code: 'SK', name: 'Eslováquia' },
  { code: 'SI', name: 'Eslovênia' },
  { code: 'LT', name: 'Lituânia' },
  { code: 'LV', name: 'Letônia' },
  { code: 'EE', name: 'Estônia' },
  { code: 'CU', name: 'Cuba' },
  { code: 'DO', name: 'República Dominicana' },
  { code: 'CR', name: 'Costa Rica' },
  { code: 'PA', name: 'Panamá' },
];

export const WORLD_COUNTRIES: CountryInfo[] = RAW_COUNTRIES.map((c) => ({
  code: c.code,
  name: c.name,
  flag: countryFlagEmoji(c.code),
}));

export function findCountryByCode(code: string): CountryInfo {
  const upper = code.trim().toUpperCase();
  return (
    WORLD_COUNTRIES.find((c) => c.code === upper) ?? {
      code: upper || 'BR',
      name: upper || 'Brasil',
      flag: countryFlagEmoji(upper || 'BR'),
    }
  );
}
