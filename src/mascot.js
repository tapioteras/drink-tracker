// Tikka, the app's own woodpecker mascot (original drawing). Mood follows the estimated promille.
export function maskotti(p, koko = 88) {
  const mieli = p <= 0.005 ? 'selva' : p < 0.5 ? 'iloinen' : p < 1.0 ? 'huppelissa' : 'humala';
  const silma = {
    selva: '<circle cx="36" cy="28" r="7" fill="#FFF8EC"/><circle cx="35" cy="28" r="3.5" fill="#1D1B18"/>',
    iloinen: '<circle cx="36" cy="28" r="7" fill="#FFF8EC"/><circle cx="35" cy="29" r="3.5" fill="#1D1B18"/>',
    huppelissa: '<circle cx="36" cy="28" r="7" fill="#FFF8EC"/><path d="M30 27 Q36 31 42 27" stroke="#1D1B18" stroke-width="3" fill="none" stroke-linecap="round"/>',
    humala: '<circle cx="36" cy="28" r="7" fill="#FFF8EC"/><path d="M36 28 m-4 0 a4 4 0 1 1 4 4 a2.5 2.5 0 1 1 -2.5 -2.5" stroke="#1D1B18" stroke-width="2" fill="none"/>',
  }[mieli];
  const suu = {
    selva: '<path d="M31 41 Q36 43 42 41" stroke="#1D1B18" stroke-width="3" fill="none" stroke-linecap="round"/>',
    iloinen: '<path d="M30 40 Q36 46 44 40" stroke="#1D1B18" stroke-width="3" fill="none" stroke-linecap="round"/>',
    huppelissa: '<path d="M30 41 Q36 47 44 39" stroke="#1D1B18" stroke-width="3" fill="none" stroke-linecap="round"/>',
    humala: '<path d="M30 42 Q34 38 38 42 Q42 46 45 41" stroke="#1D1B18" stroke-width="3" fill="none" stroke-linecap="round"/>',
  }[mieli];
  const kallistus = { selva: 0, iloinen: -3, huppelissa: -8, humala: -14 }[mieli];
  const kuvaus = { selva: 'Tikka on selvänä', iloinen: 'Tikka on iloinen', huppelissa: 'Tikka on huppelissa', humala: 'Tikka on humalassa' }[mieli];
  return `<svg class="maskotti ${mieli}" width="${koko}" height="${Math.round(koko * 104 / 96)}" viewBox="0 0 96 104" role="img" aria-label="${kuvaus}">
  <path d="M60 100 L66 70" stroke="#5A3A22" stroke-width="8" stroke-linecap="round"/>
  <g class="lintu" transform="rotate(${kallistus} 48 70)">
    <ellipse cx="44" cy="62" rx="24" ry="30" fill="#2F7A3B"/>
    <ellipse cx="40" cy="70" rx="13" ry="18" fill="#E9E2C8"/>
    <path d="M58 52 Q80 70 70 98 L60 90 Q66 72 52 60 Z" fill="#245F2E"/>
    <g class="paa">
      <circle cx="44" cy="30" r="20" fill="#2F7A3B"/>
      <path d="M28 22 Q38 2 58 16 Q50 14 44 18 Z" fill="#C4122F" stroke="#FFF8EC" stroke-width="2"/>
      <path d="M24 34 L2 38 L24 40 Z" fill="#E8B23A"/>
      ${silma}${suu}
      <path d="M40 34 L54 40" stroke="#1D1B18" stroke-width="4" stroke-linecap="round"/>
    </g>
  </g>
</svg>`;
}
