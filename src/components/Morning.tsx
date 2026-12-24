/** Morning light through leaves, on the table around the book. It never falls on the words. */
export function Morning() {
  return (
    <div className="morning" aria-hidden="true">
      <Branch />
      <Branch />
    </div>
  );
}

function Branch() {
  return (
    <svg viewBox="-40 -40 640 500">
      <path d="M-20 60L330 250M90 -30L420 120M-30 250L240 420M250 -20L560 60" fill="none" stroke="currentColor" strokeWidth="5" />
      <g fill="currentColor">
        <path d="M0 0C20 -18 50 -13 67 0C50 13 20 18 0 0" transform="translate(19 81) rotate(62)" />
        <path d="M0 0C14 -13 35 -9 47 0C35 9 14 13 0 0" transform="translate(58 102) rotate(-12)" />
        <path d="M0 0C16 -15 41 -11 54 0C41 11 16 15 0 0" transform="translate(97 123) rotate(79)" />
        <path d="M0 0C17 -16 44 -12 58 0C44 12 17 16 0 0" transform="translate(136 144) rotate(-13)" />
        <path d="M0 0C15 -14 38 -10 51 0C38 10 15 14 0 0" transform="translate(174 166) rotate(79)" />
        <path d="M0 0C16 -14 40 -11 53 0C40 11 16 14 0 0" transform="translate(213 187) rotate(-21)" />
        <path d="M0 0C12 -11 31 -8 41 0C31 8 12 11 0 0" transform="translate(252 208) rotate(80)" />
        <path d="M0 0C16 -14 39 -10 52 0C39 10 16 14 0 0" transform="translate(291 229) rotate(-14)" />
        <path d="M0 0C10 -9 25 -7 33 0C25 7 10 9 0 0" transform="translate(330 250) rotate(78)" />
        <path d="M0 0C17 -15 41 -11 55 0C41 11 17 15 0 0" transform="translate(127 -13) rotate(73)" />
        <path d="M0 0C19 -17 47 -12 62 0C47 12 19 17 0 0" transform="translate(163 3) rotate(-30)" />
        <path d="M0 0C16 -14 40 -11 53 0C40 11 16 14 0 0" transform="translate(200 20) rotate(61)" />
        <path d="M0 0C17 -15 43 -11 57 0C43 11 17 15 0 0" transform="translate(237 37) rotate(-30)" />
        <path d="M0 0C16 -14 39 -10 52 0C39 10 16 14 0 0" transform="translate(273 53) rotate(73)" />
        <path d="M0 0C18 -16 45 -12 60 0C45 12 18 16 0 0" transform="translate(310 70) rotate(-30)" />
        <path d="M0 0C13 -12 32 -9 43 0C32 9 13 12 0 0" transform="translate(347 87) rotate(67)" />
        <path d="M0 0C13 -11 32 -8 42 0C32 8 13 11 0 0" transform="translate(383 103) rotate(-28)" />
        <path d="M0 0C12 -11 30 -8 40 0C30 8 12 11 0 0" transform="translate(420 120) rotate(62)" />
        <path d="M0 0C15 -14 38 -10 50 0C38 10 15 14 0 0" transform="translate(4 271) rotate(76)" />
        <path d="M0 0C17 -15 41 -11 55 0C41 11 17 15 0 0" transform="translate(38 293) rotate(-22)" />
        <path d="M0 0C19 -17 47 -12 62 0C47 12 19 17 0 0" transform="translate(71 314) rotate(82)" />
        <path d="M0 0C14 -12 34 -9 45 0C34 9 14 12 0 0" transform="translate(105 335) rotate(-3)" />
        <path d="M0 0C15 -14 38 -10 50 0C38 10 15 14 0 0" transform="translate(139 356) rotate(79)" />
        <path d="M0 0C12 -11 30 -8 40 0C30 8 12 11 0 0" transform="translate(173 378) rotate(-11)" />
        <path d="M0 0C11 -9 26 -7 35 0C26 7 11 9 0 0" transform="translate(206 399) rotate(86)" />
        <path d="M0 0C12 -11 31 -8 41 0C31 8 12 11 0 0" transform="translate(240 420) rotate(-10)" />
        <path d="M0 0C20 -18 50 -13 66 0C50 13 20 18 0 0" transform="translate(294 -9) rotate(63)" />
        <path d="M0 0C14 -12 34 -9 45 0C34 9 14 12 0 0" transform="translate(339 3) rotate(-31)" />
        <path d="M0 0C14 -12 35 -9 46 0C35 9 14 12 0 0" transform="translate(383 14) rotate(57)" />
        <path d="M0 0C14 -13 36 -10 48 0C36 10 14 13 0 0" transform="translate(427 26) rotate(-28)" />
        <path d="M0 0C15 -13 37 -10 49 0C37 10 15 13 0 0" transform="translate(471 37) rotate(56)" />
        <path d="M0 0C12 -11 30 -8 40 0C30 8 12 11 0 0" transform="translate(516 49) rotate(-33)" />
        <path d="M0 0C13 -12 33 -9 44 0C33 9 13 12 0 0" transform="translate(560 60) rotate(68)" />
      </g>
    </svg>
  );
}
