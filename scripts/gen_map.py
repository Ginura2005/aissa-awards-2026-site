import re
import sys

# Usage: python scripts/gen_map.py [scripts/lk.svg] [src/components/SriLankaMap.tsx]
svg_file = sys.argv[1] if len(sys.argv) > 1 else 'scripts/lk.svg'
with open(svg_file, 'r', encoding='utf-8') as f:
    content = f.read()

# Extract paths with the pattern in the actual SVG: d="..." id="..." name="..."
paths = re.findall(r'<path\s+d="([^"]+)"\s+id="([^"]+)"\s+name="([^"]+)"', content)
print(f"Found {len(paths)} paths: {[p[1] for p in paths]}")

# AISSA Districts mapping
groups = {
    'd1': ['LK11'],
    'd2': ['LK12'],
    'd3': ['LK13'],
    'd4': ['LK21', 'LK22', 'LK23'],
    'd5': ['LK31', 'LK32', 'LK33'],
    'd6': ['LK81', 'LK82', 'LK91', 'LK92'],
    'd7': ['LK71', 'LK72', 'LK61', 'LK62'],
    'd8': ['LK41', 'LK42', 'LK43', 'LK44', 'LK45', 'LK53', 'LK51', 'LK52'],
}

# AISSA district metadata
district_meta = {
    'd1': { 'name': 'AWC', 'full': 'Western Colombo',           'base': '#FDE68A', 'hover': '#D4AF37', 'stroke': '#92400E', 'text': '#78350F' },
    'd2': { 'name': 'AWG', 'full': 'Western Gampaha',           'base': '#A7F3D0', 'hover': '#059669', 'stroke': '#065F46', 'text': '#064E3B' },
    'd3': { 'name': 'AWK', 'full': 'Western Kalutara',          'base': '#BFDBFE', 'hover': '#3B82F6', 'stroke': '#1E40AF', 'text': '#1E3A8A' },
    'd4': { 'name': 'AC',  'full': 'Central',                   'base': '#FED7AA', 'hover': '#EA580C', 'stroke': '#9A3412', 'text': '#7C2D12' },
    'd5': { 'name': 'AS',  'full': 'Southern',                  'base': '#FBCFE8', 'hover': '#DB2777', 'stroke': '#9D174D', 'text': '#831843' },
    'd6': { 'name': 'AUS', 'full': 'Uva / Sabaragamuwa',        'base': '#DDD6FE', 'hover': '#7C3AED', 'stroke': '#4C1D95', 'text': '#3B0764' },
    'd7': { 'name': 'ANCW','full': 'North Central / North West', 'base': '#A5F3FC', 'hover': '#0891B2', 'stroke': '#164E63', 'text': '#083344' },
    'd8': { 'name': 'ANE', 'full': 'Northern / Eastern',        'base': '#FEF08A', 'hover': '#CA8A04', 'stroke': '#713F12', 'text': '#713F12' },
}

component = '''import React from 'react';

export const AISSA_DISTRICT_MAP: Record<string, { name: string; full: string; districts: string[] }> = {
  d1: { name: 'AWC',  full: 'Western Colombo',             districts: ['Colombo'] },
  d2: { name: 'AWG',  full: 'Western Gampaha',             districts: ['Gampaha'] },
  d3: { name: 'AWK',  full: 'Western Kalutara',            districts: ['Kalutara'] },
  d4: { name: 'AC',   full: 'Central',                     districts: ['Kandy', 'Matale', 'Nuwara Eliya'] },
  d5: { name: 'AS',   full: 'Southern',                    districts: ['Galle', 'Matara', 'Hambantota'] },
  d6: { name: 'AUS',  full: 'Uva / Sabaragamuwa',          districts: ['Badulla', 'Monaragala', 'Ratnapura', 'Kegalle'] },
  d7: { name: 'ANCW', full: 'North Central / North West',  districts: ['Anuradhapura', 'Polonnaruwa', 'Kurunegala', 'Puttalam'] },
  d8: { name: 'ANE',  full: 'Northern / Eastern',          districts: ['Jaffna', 'Kilinochchi', 'Mannar', 'Vavuniya', 'Mullaitivu', 'Batticaloa', 'Ampara', 'Trincomalee'] },
};

// Map each Sri Lanka district name to its AISSA district id
export const SL_DISTRICT_TO_AISSA: Record<string, string> = {
  Colombo: 'd1', Gampaha: 'd2', Kalutara: 'd3',
  Kandy: 'd4', Matale: 'd4', 'Nuwara Eliya': 'd4',
  Galle: 'd5', Matara: 'd5', Hambantota: 'd5',
  Badulla: 'd6', Monaragala: 'd6', Ratnapura: 'd6', Kegalle: 'd6',
  Anuradhapura: 'd7', Polonnaruwa: 'd7', Kurunegala: 'd7', Puttalam: 'd7',
  Jaffna: 'd8', Kilinochchi: 'd8', Mannar: 'd8', Vavuniya: 'd8',
  Mullaitivu: 'd8', Batticaloa: 'd8', Ampara: 'd8', Trincomalee: 'd8',
};

interface SriLankaMapProps {
  selectedDistrict: string | null;
  hoveredDistrict: string | null;
  setHoveredDistrict: (id: string | null) => void;
  onSelectDistrict: (id: string | null) => void;
}

const COLORS: Record<string, { base: string; hover: string; selected: string; stroke: string }> = {
  d1: { base: '#FDE68A55', hover: '#FDE68A', selected: '#D4AF37', stroke: '#92400E' },
  d2: { base: '#A7F3D055', hover: '#A7F3D0', selected: '#059669', stroke: '#065F46' },
  d3: { base: '#BFDBFE55', hover: '#BFDBFE', selected: '#3B82F6', stroke: '#1E40AF' },
  d4: { base: '#FED7AA55', hover: '#FED7AA', selected: '#EA580C', stroke: '#9A3412' },
  d5: { base: '#FBCFE855', hover: '#FBCFE8', selected: '#DB2777', stroke: '#9D174D' },
  d6: { base: '#DDD6FE55', hover: '#DDD6FE', selected: '#7C3AED', stroke: '#4C1D95' },
  d7: { base: '#A5F3FC55', hover: '#A5F3FC', selected: '#0891B2', stroke: '#164E63' },
  d8: { base: '#FEF08A55', hover: '#FEF08A', selected: '#CA8A04', stroke: '#713F12' },
};

export default function SriLankaMap({ selectedDistrict, hoveredDistrict, setHoveredDistrict, onSelectDistrict }: SriLankaMapProps) {
  const getColor = (id: string) => {
    const c = COLORS[id];
    if (selectedDistrict === id) return { fill: c.selected, stroke: c.stroke, width: '3' };
    if (hoveredDistrict === id) return { fill: c.hover, stroke: c.stroke, width: '2.5' };
    return { fill: c.base, stroke: 'rgba(255,255,255,0.25)', width: '1' };
  };

  return (
    <svg viewBox="200 0 600 1000" className="w-full h-full" style={{ filter: 'drop-shadow(0 4px 24px rgba(0,0,0,0.5))' }}>
      <defs>
        <filter id="district-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
      </defs>
      <g>
'''

for district_id, path_ids in groups.items():
    d_paths = []
    for p in paths:
        if p[1] in path_ids:
            d_paths.append(p[0])
    d_string = " ".join(d_paths)
    
    component += f'''        <path
          d="{d_string}"
          fill={{getColor('{district_id}').fill}}
          stroke={{getColor('{district_id}').stroke}}
          strokeWidth={{getColor('{district_id}').width}}
          className="cursor-pointer transition-all duration-200 origin-center"
          style={{{{ filter: (hoveredDistrict === '{district_id}' || selectedDistrict === '{district_id}') ? 'url(#district-glow)' : 'none' }}}}
          onMouseEnter={{() => setHoveredDistrict('{district_id}')}}
          onMouseLeave={{() => setHoveredDistrict(null)}}
          onClick={{() => onSelectDistrict(selectedDistrict === '{district_id}' ? null : '{district_id}')}}
        />
'''

component += '''      </g>
    </svg>
  );
}
'''

out = sys.argv[2] if len(sys.argv) > 2 else 'src/components/SriLankaMap.tsx'
with open(out, 'w', encoding='utf-8') as f:
    f.write(component)
print(f"Created {out}")
