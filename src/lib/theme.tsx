// Identidad visual por región: cada viaje toma los colores y el paisaje de su destino.
import { airportByIata } from '../../shared/airports';

export type Region = 'patagonia' | 'norte' | 'cuyo' | 'litoral' | 'centro';

const REGION_OF: Record<string, Region> = {
  'Río Negro': 'patagonia', Neuquén: 'patagonia', Chubut: 'patagonia', 'Santa Cruz': 'patagonia', 'Tierra del Fuego': 'patagonia',
  Salta: 'norte', Jujuy: 'norte', Tucumán: 'norte', Catamarca: 'norte', 'La Rioja': 'norte', 'Santiago del Estero': 'norte',
  Mendoza: 'cuyo', 'San Juan': 'cuyo', 'San Luis': 'cuyo',
  Misiones: 'litoral', Corrientes: 'litoral', Chaco: 'litoral', Formosa: 'litoral', 'Entre Ríos': 'litoral', 'Santa Fe': 'litoral',
};

export const regionOf = (province: string): Region => REGION_OF[province] ?? 'centro';
export const regionOfIata = (iata: string) => regionOf(airportByIata(iata)?.province ?? '');

export const THEMES: Record<Region, { from: string; to: string; ink: string; soft: string; label: string }> = {
  patagonia: { from: '#1e6f9f', to: '#7cc6d9', ink: '#0d3b56', soft: '#e3f3f8', label: 'Patagonia' },
  norte: { from: '#c2502b', to: '#f2a65a', ink: '#5a210f', soft: '#fcebdf', label: 'Norte' },
  cuyo: { from: '#7a2c58', to: '#d77a8f', ink: '#3d1029', soft: '#f8e6ec', label: 'Cuyo' },
  litoral: { from: '#1f7a4c', to: '#7fc77d', ink: '#0c3a22', soft: '#e3f4e4', label: 'Litoral' },
  centro: { from: '#0b6bb5', to: '#4fb3ef', ink: '#073657', soft: '#e2f1fc', label: 'Centro' },
};

/** Silueta del paisaje de cada región (montañas, cerros de colores, viñedos, selva, sierras). */
export function Landscape({ region, className = '' }: { region: Region; className?: string }) {
  const common = { className, viewBox: '0 0 400 120', preserveAspectRatio: 'none', 'aria-hidden': true } as const;
  switch (region) {
    case 'patagonia':
      return (
        <svg {...common}>
          <path d="M0 120 L0 70 L40 40 L70 62 L110 18 L150 60 L180 44 L220 80 L260 30 L300 66 L340 46 L400 78 L400 120Z" fill="#fff" opacity=".18" />
          <path d="M110 18 L124 32 L114 30 L104 36 Z M260 30 L272 43 L262 41 L252 46Z" fill="#fff" opacity=".7" />
          <path d="M0 120 L0 95 Q100 82 200 96 T400 90 L400 120Z" fill="#fff" opacity=".22" />
        </svg>
      );
    case 'norte':
      return (
        <svg {...common}>
          <path d="M0 120 L0 80 Q40 50 80 70 Q120 40 170 68 Q220 46 260 70 Q320 38 400 66 L400 120Z" fill="#fff" opacity=".16" />
          <path d="M0 120 L0 98 Q60 80 120 96 Q200 78 260 94 Q330 80 400 92 L400 120Z" fill="#fff" opacity=".22" />
          <rect x="330" y="60" width="6" height="34" rx="3" fill="#fff" opacity=".5" />
          <rect x="322" y="70" width="5" height="14" rx="2.5" fill="#fff" opacity=".5" />
          <rect x="339" y="66" width="5" height="16" rx="2.5" fill="#fff" opacity=".5" />
        </svg>
      );
    case 'cuyo':
      return (
        <svg {...common}>
          <path d="M0 120 L0 60 L60 24 L110 54 L170 14 L240 50 L300 22 L360 48 L400 36 L400 120Z" fill="#fff" opacity=".15" />
          {Array.from({ length: 9 }, (_, i) => (
            <path key={i} d={`M${i * 48 - 10} 120 Q${i * 48 + 14} 92 ${i * 48 + 40} 120`} stroke="#fff" strokeOpacity=".3" strokeWidth="3" fill="none" />
          ))}
        </svg>
      );
    case 'litoral':
      return (
        <svg {...common}>
          {Array.from({ length: 7 }, (_, i) => (
            <g key={i} opacity=".22" fill="#fff">
              <circle cx={i * 62 + 20} cy={70 - (i % 3) * 8} r={24 + (i % 2) * 8} />
            </g>
          ))}
          <path d="M0 120 L0 96 Q50 86 100 96 T200 96 T300 96 T400 96 L400 120Z" fill="#fff" opacity=".28" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <path d="M0 120 L0 86 Q70 58 140 80 Q210 54 280 78 Q340 62 400 74 L400 120Z" fill="#fff" opacity=".18" />
          <circle cx="340" cy="34" r="16" fill="#fcd772" opacity=".85" />
          <path d="M0 120 L0 102 L400 98 L400 120Z" fill="#fff" opacity=".2" />
        </svg>
      );
  }
}
