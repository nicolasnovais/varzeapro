// Overall e divisões da carta. A fórmula é espelhada em compute_overall()
// (supabase/migrations/0001_foundation_schema.sql); mantenha as duas iguais.

export const POSITIONS = ['GOL', 'ZAG', 'LAT', 'VOL', 'MEI', 'ATA'];
export const POSITION_LABELS = {
  GOL: 'Goleiro', ZAG: 'Zagueiro', LAT: 'Lateral', VOL: 'Volante', MEI: 'Meia', ATA: 'Atacante',
};
export const FOOT_LABELS = { D: 'Direito', E: 'Esquerdo', AMBOS: 'Ambos' };

export const ATTR_KEYS = ['pac', 'sho', 'pas', 'dri', 'def', 'phy'];
export const ATTR_LABELS = { pac: 'RIT', sho: 'FIN', pas: 'PAS', dri: 'DRI', def: 'DEF', phy: 'FIS' };
export const ATTR_NAMES = {
  pac: 'Ritmo', sho: 'Finalização', pas: 'Passe', dri: 'Drible', def: 'Defesa', phy: 'Físico',
};
export const ATTR_MIN = 1;
export const ATTR_MAX = 99;
export const ATTR_DEFAULT = 50;
export const CAP = { sum: 360, overall: 65 };

// Pesos em pontos percentuais, na ordem de ATTR_KEYS. Cada linha soma 100.
export const WEIGHTS = {
  GOL: [5, 0, 15, 5, 45, 30],
  ZAG: [10, 0, 10, 5, 45, 30],
  LAT: [25, 5, 20, 15, 25, 10],
  VOL: [10, 5, 25, 15, 30, 15],
  MEI: [10, 20, 30, 25, 5, 10],
  ATA: [25, 35, 10, 20, 0, 10],
};

export function computeOverall(position, attrs) {
  const weights = WEIGHTS[position] ?? WEIGHTS.MEI;
  const total = ATTR_KEYS.reduce((acc, key, i) => acc + attrs[key] * weights[i], 0);
  return Math.round(total / 100);
}

export function attrSum(attrs) {
  return ATTR_KEYS.reduce((acc, key) => acc + attrs[key], 0);
}

export function attrsFromProfile(profile) {
  return Object.fromEntries(ATTR_KEYS.map((key) => [key, profile[`attr_${key}`] ?? ATTR_DEFAULT]));
}

export const DIVISIONS = [
  { key: 'bronze', label: 'Bronze', min: 1 },
  { key: 'prata', label: 'Prata', min: 20 },
  { key: 'ouro', label: 'Ouro', min: 40 },
  { key: 'elite', label: 'Elite', min: 60 },
  { key: 'lenda', label: 'Lenda', min: 80 },
  { key: 'icone', label: 'Ícone da Várzea', min: 100 },
];

export function divisionForLevel(level) {
  let current = DIVISIONS[0];
  for (const division of DIVISIONS) if (level >= division.min) current = division;
  return current;
}

export const GOD_DIVISION = { key: 'dono-da-rua', label: 'Dono da Rua' };

// A divisão do master não vem do nível: nenhum jogador chega nela.
export function divisionFor(profile, { god = false } = {}) {
  return god ? GOD_DIVISION : divisionForLevel(profile?.level ?? 1);
}
