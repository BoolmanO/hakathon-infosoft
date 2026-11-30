/**
 * Фигурка-талисман Kerno: чиби в деловом костюме, перекрашенный
 * в палитру приложения (фиолетовый primary → бирюзовый library).
 * Вектор, поэтому масштабируется без потерь и работает в обеих темах.
 */
export function KernoMascot({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 240 340"
      role="img"
      aria-label="Талисман Kerno"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="kerno-suit" x1="12%" y1="0%" x2="88%" y2="100%">
          <stop offset="0%" stopColor="#8574f2" />
          <stop offset="42%" stopColor="#5344c2" />
          <stop offset="100%" stopColor="#14695b" />
        </linearGradient>
        <linearGradient id="kerno-suit-dark" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#463a9e" />
          <stop offset="100%" stopColor="#1c5a52" />
        </linearGradient>
        <linearGradient id="kerno-tie" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#8fd2c1" />
          <stop offset="55%" stopColor="#14695b" />
          <stop offset="100%" stopColor="#5344c2" />
        </linearGradient>
        <linearGradient id="kerno-hair" x1="24%" y1="0%" x2="76%" y2="100%">
          <stop offset="0%" stopColor="#453a72" />
          <stop offset="100%" stopColor="#241f3d" />
        </linearGradient>
        <linearGradient id="kerno-base" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#3b3363" />
          <stop offset="100%" stopColor="#1b172c" />
        </linearGradient>
        <linearGradient id="kerno-shoe" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#3a3358" />
          <stop offset="100%" stopColor="#15121f" />
        </linearGradient>
        <radialGradient id="kerno-skin" cx="36%" cy="26%" r="80%">
          <stop offset="0%" stopColor="#fff0e2" />
          <stop offset="62%" stopColor="#f8d3b8" />
          <stop offset="100%" stopColor="#dea78a" />
        </radialGradient>
        <linearGradient id="kerno-iris" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#6fb3e8" />
          <stop offset="55%" stopColor="#3c6fc4" />
          <stop offset="100%" stopColor="#5344c2" />
        </linearGradient>
      </defs>

      {/* подставка */}
      <ellipse cx="120" cy="323" rx="67" ry="12" fill="url(#kerno-base)" />
      <ellipse cx="120" cy="319" rx="67" ry="12" fill="#4a4176" opacity="0.55" />

      {/* ноги */}
      <rect x="86" y="258" width="26" height="52" rx="12" fill="url(#kerno-suit-dark)" />
      <rect x="128" y="258" width="26" height="52" rx="12" fill="url(#kerno-suit-dark)" />

      {/* туфли */}
      <path d="M84 306 q0 -10 13 -10 h12 q10 0 10 9 v5 q0 6 -8 6 h-21 q-6 0 -6 -6 z" fill="url(#kerno-shoe)" />
      <path d="M141 306 q0 -10 13 -10 h12 q10 0 10 9 v5 q0 6 -8 6 h-21 q-6 0 -6 -6 z" fill="url(#kerno-shoe)" />
      <ellipse cx="98" cy="303" rx="11" ry="4" fill="#8f84c9" opacity="0.5" />
      <ellipse cx="154" cy="303" rx="11" ry="4" fill="#8f84c9" opacity="0.5" />

      {/* пиджак */}
      <path
        d="M120 196 q44 0 50 16 l7 52 q-10 8 -57 8 q-47 0 -57 -8 l7 -52 q6 -16 50 -16 z"
        fill="url(#kerno-suit)"
      />

      {/* руки в карманах */}
      <path d="M72 214 q-9 26 -6 48 q1 10 12 10 q10 0 9 -11 l-3 -44 z" fill="url(#kerno-suit-dark)" />
      <path d="M168 214 q9 26 6 48 q-1 10 -12 10 q-10 0 -9 -11 l3 -44 z" fill="url(#kerno-suit-dark)" />

      {/* рубашка */}
      <path d="M103 197 l17 40 l17 -40 q-17 -5 -34 0 z" fill="#fdfcff" />

      {/* лацканы */}
      <path d="M103 197 l17 40 l-24 -12 q-2 -16 7 -28 z" fill="url(#kerno-suit-dark)" opacity="0.92" />
      <path d="M137 197 l-17 40 l24 -12 q2 -16 -7 -28 z" fill="url(#kerno-suit-dark)" opacity="0.92" />

      {/* галстук */}
      <path d="M114 200 h12 l-2 8 h-8 z" fill="url(#kerno-tie)" />
      <path d="M115 210 h10 l4 26 -9 12 -9 -12 z" fill="url(#kerno-tie)" />
      <path d="M118 214 l3 4 l-3 4 l-3 -4 z" fill="#fdfcff" opacity="0.32" />
      <path d="M119 228 l3 4 l-3 4 l-3 -4 z" fill="#fdfcff" opacity="0.24" />

      {/* ремень */}
      <rect x="80" y="262" width="80" height="9" rx="4" fill="#2a2445" />
      <rect x="113" y="260" width="15" height="13" rx="3" fill="#c9c2e8" />

      {/* шея */}
      <rect x="110" y="176" width="20" height="24" rx="8" fill="#e0a98c" />

      {/* уши */}
      <ellipse cx="55" cy="112" rx="9" ry="12" fill="#eebb9f" />
      <ellipse cx="185" cy="112" rx="9" ry="12" fill="#eebb9f" />

      {/* голова */}
      <ellipse cx="120" cy="104" rx="67" ry="72" fill="url(#kerno-skin)" />

      {/* волосы */}
      <path
        d="M52 100 q1 -58 68 -62 q67 4 68 62 q-9 -30 -26 -38 q-24 14 -42 14 q-18 0 -42 -14 q-17 8 -26 38 z"
        fill="url(#kerno-hair)"
      />
      <path d="M70 58 q22 -20 50 -20 q-26 6 -38 26 z" fill="#5a4d94" opacity="0.5" />

      {/* брови */}
      <path d="M82 86 q14 -8 29 -2" stroke="#2f2848" strokeWidth="7" strokeLinecap="round" fill="none" />
      <path d="M158 86 q-14 -8 -29 -2" stroke="#2f2848" strokeWidth="7" strokeLinecap="round" fill="none" />

      {/* глаза */}
      <ellipse cx="96" cy="113" rx="16" ry="18" fill="#fdfcff" />
      <ellipse cx="144" cy="113" rx="16" ry="18" fill="#fdfcff" />
      <circle cx="97" cy="114" r="11" fill="url(#kerno-iris)" />
      <circle cx="143" cy="114" r="11" fill="url(#kerno-iris)" />
      <circle cx="97" cy="114" r="5" fill="#231d38" />
      <circle cx="143" cy="114" r="5" fill="#231d38" />
      <circle cx="93" cy="109" r="3.6" fill="#ffffff" />
      <circle cx="139" cy="109" r="3.6" fill="#ffffff" />
      <circle cx="101" cy="119" r="1.8" fill="#ffffff" opacity="0.65" />
      <circle cx="147" cy="119" r="1.8" fill="#ffffff" opacity="0.65" />

      {/* нос */}
      <path d="M120 128 q4 8 0 10 q-4 -2 0 -10 z" fill="#d79a7d" opacity="0.85" />

      {/* рот */}
      <path d="M109 150 q11 8 22 0" stroke="#b3705a" strokeWidth="3.4" strokeLinecap="round" fill="none" />
    </svg>
  );
}
