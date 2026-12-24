import { Kalam, La_Belle_Aurore } from "next/font/google";

// The reader's own hand, in two scripts. Print belongs to the authors, so nothing of theirs is ever set in it.
const latin = La_Belle_Aurore({ variable: "--font-hand", subsets: ["latin"], weight: "400" });
const devanagari = Kalam({ variable: "--font-hand-hindi", subsets: ["devanagari"], weight: "300", preload: false });

export const hand = `${latin.variable} ${devanagari.variable}`;
