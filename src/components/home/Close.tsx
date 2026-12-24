import type { ReactNode } from "react";
import { BRAND } from "@/lib/brand";
import s from "./Close.module.css";

/** The last page: evening over paper hills, and somebody still reading. */
export function Footer() {
  const { word, said, kind, meaning } = BRAND.entry;
  return (
    <footer className={s.footer}>
      <div className={s.land} aria-hidden="true">
        <Layer className={s.sun}><circle cx="324" cy="150" r="78" fill="#cf4419" /><circle cx="324" cy="150" r="97" fill="none" stroke="#d39d7a" strokeWidth="2" strokeDasharray="2 10" strokeLinecap="round" /></Layer>
        <Layer className={s.far}><path fill="#ecd9bf" d="M0 206C150 150 300 160 470 204C620 128 800 106 980 172C1140 126 1300 142 1440 186V345H0Z" /></Layer>
        <Layer className={s.middle}><path fill="#d39d7a" d="M0 236C190 184 380 226 560 246C760 184 940 208 1100 236C1240 196 1360 206 1440 226V345H0Z" /></Layer>
        <Layer className={s.near}>
          <path fill="#7a3f28" d="M1106 262C1110 222 1108 196 1098 168L1108 164L1116 190L1130 158L1139 162L1126 202C1124 226 1126 244 1132 262Z" />
          <path fill="#b5603c" d="M1056 170C1030 160 1032 126 1058 122C1056 92 1092 76 1112 92C1134 68 1174 80 1174 110C1200 118 1200 152 1176 162C1160 182 1132 178 1120 168C1102 184 1068 188 1056 170Z" />
          <path fill="#a15334" d="M1120 168C1132 178 1160 182 1176 162C1200 152 1200 118 1174 110C1176 136 1156 160 1120 168Z" />
          {/* Someone under the tree with a book. */}
          <path fill="#2e1a14" d="M1090 262C1084 240 1090 224 1100 222C1110 222 1112 234 1110 246L1078 240L1062 262H1052L1070 230L1096 240V262Z" />
          <path fill="#dfbf9c" d="M1100 200a11 11 0 1 0 0.1 0Z" /><path fill="#2e1a14" d="M1089 210C1088 194 1112 194 1112 212C1108 204 1098 202 1089 210Z" />
          <path fill="#fdf6ea" d="M1062 222L1076 214L1090 224L1076 232Z" /><path fill="#cf4419" d="M1060 224L1076 234L1092 226L1076 237Z" />
          <path fill="#b5603c" d="M0 284C240 236 430 262 640 284C860 246 1040 240 1230 262C1330 274 1400 268 1440 258V345H0Z" />
        </Layer>
        <Layer className={s.front}><path fill="#3a2018" d="M0 316C300 286 700 328 960 308C1160 294 1320 316 1440 302V345H0Z" /></Layer>
      </div>
      <div className={s.colophon}>
        <p className={s.entry}><strong>{word}</strong> <span>/{said}/</span> <em>{kind}</em> <span className={s.meaning}>{meaning}</span></p>
        <div>
          <p>
            Built on Sarvam. Prism finds the line that answers you and marks what you know. Saaras hears you, and Bulbul gives the characters their voices.
            Sarvam 105B writes the questions, Mayura translates, and Document AI reads the pages you add.
          </p>
          <p>There is no account. Your chapters, and what you said about them, stay in this browser. Your voice and pages go to Sarvam only to be processed, and Document AI holds an uploaded file for 45 days.</p>
          <p>Every book on the shelf is in the public domain in India, and each one says where its text comes from. Set in Newsreader and Instrument Sans. Made for the Sarvam AI Year-End Hackathon.</p>
        </div>
      </div>
    </footer>
  );
}

const Layer = ({ className, children }: { className: string; children: ReactNode }) => (
  <svg className={className} viewBox="0 0 1440 340" preserveAspectRatio="xMidYMax slice">{children}</svg>
);
