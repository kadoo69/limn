import type { ReactNode } from "react";

const cream = "#fdf6ea";
const sand = "#ecd9bf";
const straw = "#dfbf9c";
const clay = "#d39d7a";
const rust = "#b5603c";
const umber = "#7a3f28";
const dark = "#2e1a14";
const red = "#cf4419";

/** What makes one writer look like themselves, cut from flat paper. Everything is drawn around a head at (120, 96). */
interface Look {
  skin: string;
  coat: string;
  sleeve: string;
  /** Behind the shoulders: long hair, a wig's tail. */
  behind?: ReactNode;
  /** On the chest, over the coat. */
  dress: ReactNode;
  /** Hair, beard, hat, glasses. */
  head: ReactNode;
}

const lapels = (shirt: string, tie: string) => (
  <>
    <path fill={shirt} d="M100 166L120 176L140 166L134 230H106Z" />
    <path fill={tie} d="M112 174H128L124 184L129 226L120 236L111 226L116 184Z" />
  </>
);
const cravat = (
  <>
    <path fill={cream} d="M98 158C106 168 134 168 142 158L146 178C140 186 132 184 128 182L134 222L120 232L106 222L112 182C106 186 100 184 94 178Z" />
    <path fill={sand} d="M112 182H128L124 192H116Z" />
  </>
);
const glasses = <path fill="none" stroke={dark} strokeWidth="2.4" d="M96 100a10 10 0 1 0 20 0a10 10 0 1 0 -20 0ZM124 100a10 10 0 1 0 20 0a10 10 0 1 0 -20 0ZM116 99C118 96 122 96 124 99" />;
const beard = (fill: string) => <path fill={fill} d="M90 98C94 112 102 116 108 114C114 111 126 111 132 114C138 116 146 112 150 98C155 130 144 158 120 160C96 158 85 130 90 98Z" />;

const WRITERS: Record<string, Look> = {
  "william-james-habit": {
    skin: straw, coat: umber, sleeve: "#6a3522", dress: lapels(cream, dark),
    head: <>{beard(rust)}<path fill={rust} d="M89 98C80 62 98 46 122 46C146 46 160 64 151 98C148 84 146 78 138 74C124 80 104 78 97 76C92 82 91 88 89 98Z" /><path fill={dark} d="M110 122C116 118 124 118 130 122C124 126 116 126 110 122Z" /></>,
  },
  "seneca-shortness-of-life": {
    skin: clay, coat: cream, sleeve: sand,
    dress: <path fill={sand} d="M96 168C112 190 146 188 160 180L152 192C122 206 92 220 70 300H54C62 236 78 194 96 168ZM176 190C146 214 118 246 104 300H92C104 244 136 206 168 184Z" />,
    head: <><path fill={sand} d="M89 104C82 94 84 80 92 78C94 88 96 92 95 104ZM151 104C158 94 156 80 148 78C146 88 144 92 145 104Z" />{beard(sand)}<path fill={rust} d="M110 122C116 118 124 118 130 122C124 125 116 125 110 122Z" /></>,
  },
  "adam-smith-division-of-labour": {
    skin: straw, coat: rust, sleeve: "#a15334", dress: cravat,
    behind: <path fill={dark} d="M96 150H144L152 184H88Z" />,
    head: <path fill={cream} d="M92 100C76 104 74 118 80 124C74 130 78 142 88 140C96 136 98 122 96 104C98 86 104 76 120 76C136 76 142 86 144 104C142 122 144 136 152 140C162 142 166 130 160 124C166 118 164 104 148 100C168 86 154 42 120 42C86 42 72 86 92 100Z" />,
  },
  "emerson-self-reliance": {
    skin: straw, coat: dark, sleeve: "#3b241b",
    dress: <><path fill={cream} d="M94 152L118 178L108 200ZM146 152L122 178L132 200Z" /><path fill={umber} d="M102 164C112 172 128 172 138 164L140 176L124 180L132 204L120 212L108 204L116 180L100 176Z" /></>,
    head: <path fill={umber} d="M91 118C84 104 82 84 90 70C98 48 132 40 148 56C162 70 158 98 149 118C148 104 149 92 144 80C130 82 112 78 104 68C100 80 94 90 91 118Z" />,
  },
  "tagore-nationalism": {
    skin: clay, coat: rust, sleeve: "#a15334",
    behind: <path fill={sand} d="M84 80C70 110 72 150 84 176H156C168 150 170 110 156 80Z" />,
    dress: <path fill={umber} d="M94 168L120 196L146 168L154 172L128 210V300H112V210L86 172Z" />,
    head: <><path fill={cream} d="M90 96C78 66 98 42 120 42C142 42 162 66 150 96C146 80 138 70 120 66C102 70 94 80 90 96Z" /><path fill={cream} d="M89 100C94 114 104 116 109 113C115 110 125 110 131 113C136 116 146 114 151 100C158 138 148 196 120 218C92 196 82 138 89 100Z" /><path fill={sand} d="M108 124C116 118 124 118 132 124C124 128 116 128 108 124Z" /></>,
  },
  "premchand-sahitya-ka-uddeshya": {
    skin: clay, coat: cream, sleeve: sand,
    dress: <path fill={sand} d="M98 162C108 172 132 172 142 162L146 172C136 180 126 182 124 182V240H116V182C114 182 104 180 94 172Z" />,
    head: <><path fill={dark} d="M90 98C82 66 96 48 120 48C148 48 158 68 150 98C148 86 146 80 142 76C126 78 110 74 102 66C100 76 94 82 90 98Z" /><path fill={dark} d="M120 116C112 110 100 116 98 124C106 122 114 124 120 121C126 124 134 122 142 124C140 116 128 110 120 116Z" /></>,
  },
  "thoreau-walden": {
    skin: straw, coat: clay, sleeve: "#c58c68",
    dress: <><path fill={cream} d="M100 160L120 178L140 160L146 172L128 190V240H112V190L94 172Z" /><path fill={umber} d="M66 196H72V300H66ZM168 196H174V300H168Z" /></>,
    head: <><path fill={umber} d="M91 112C94 130 104 140 120 140C136 140 146 130 149 112C156 140 142 164 120 164C98 164 84 140 91 112Z" /><path fill={umber} d="M88 104C84 92 86 82 90 78H150C154 82 156 92 152 104C148 96 148 90 146 86H94C92 90 92 96 88 104Z" /><path fill={sand} d="M66 82C78 70 92 74 94 72L98 46C108 38 132 38 142 46L146 72C148 74 162 70 174 82C150 92 90 92 66 82Z" /><path fill={umber} d="M95 66C108 72 132 72 145 66L146 74C132 80 108 80 94 74Z" /></>,
  },
  "wollstonecraft-rights-of-woman": {
    skin: straw, coat: clay, sleeve: "#c58c68",
    behind: <path fill={umber} d="M88 84C70 108 74 144 86 164H154C166 144 170 108 152 84Z" />,
    dress: <path fill={cream} d="M88 172C104 164 136 164 152 172C164 178 172 188 176 198C152 206 132 224 120 244C108 224 88 206 64 198C68 188 76 178 88 172Z" />,
    head: <><path fill={umber} d="M90 106C76 92 78 60 96 50C112 38 140 40 150 54C164 68 162 94 150 106C148 90 142 80 120 78C98 80 92 90 90 106Z" /><path fill={cream} d="M80 72C84 42 104 30 122 30C144 30 160 46 162 72C148 60 136 64 120 60C104 64 92 60 80 72Z" /><path fill={rust} d="M80 72C92 60 104 64 120 60C136 64 148 60 162 72L160 78C146 68 134 72 120 68C106 72 94 68 82 78Z" /></>,
  },
  "mill-on-liberty": {
    skin: straw, coat: dark, sleeve: "#3b241b", dress: <><path fill={cream} d="M92 154L120 180L148 154L142 214H98Z" /><path fill={dark} d="M102 170L120 176L138 170V186L120 180L102 186Z" /></>,
    head: <path fill={rust} d="M91 124C80 114 80 92 86 80C88 72 94 68 98 68C94 78 96 92 98 100C100 114 98 122 91 124ZM149 124C160 114 160 92 154 80C152 72 146 68 142 68C146 78 144 92 142 100C140 114 142 122 149 124Z" />,
  },
  "marcus-aurelius-meditations": {
    skin: clay, coat: rust, sleeve: "#a15334",
    dress: <><path fill={cream} d="M92 168C104 182 136 182 148 168L160 178C146 206 100 206 84 180Z" /><path fill={umber} d="M66 186C96 212 140 222 178 208L182 220C140 236 92 226 58 198Z" /><circle cx="76" cy="190" r="9" fill={sand} /></>,
    head: <><path fill={umber} d="M92 98C82 98 78 88 84 82C76 74 82 62 92 62C92 50 106 44 114 50C120 42 134 44 138 52C150 50 160 62 154 72C164 78 162 92 150 98C150 88 146 80 138 78C132 82 126 78 120 80C112 78 106 82 100 78C94 82 92 88 92 98Z" /><path fill={umber} d="M90 98C94 112 104 116 110 113C116 110 124 110 130 113C136 116 146 112 150 98C156 104 156 114 151 118C156 126 152 136 145 138C146 148 136 154 130 152C126 160 114 160 110 152C104 154 94 148 95 138C88 136 84 126 89 118C84 114 84 104 90 98Z" /></>,
  },
  "gandhi-hind-swaraj": {
    skin: clay, coat: cream, sleeve: sand,
    dress: <path fill={sand} d="M92 168C110 190 140 186 156 176L166 184C140 208 102 226 88 300H74C82 236 78 200 84 176Z" />,
    head: <><path fill={sand} d="M91 108C84 98 84 86 90 80C93 88 95 96 95 106ZM149 108C156 98 156 86 150 80C147 88 145 96 145 106Z" /><path fill={sand} d="M120 117C112 112 104 116 101 123C108 122 114 124 120 122C126 124 132 122 139 123C136 116 128 112 120 117Z" />{glasses}</>,
  },
  "franklin-autobiography": {
    skin: straw, coat: clay, sleeve: "#c58c68", dress: cravat,
    behind: <path fill={sand} d="M94 72C74 90 72 140 80 166C92 172 148 172 160 166C168 140 166 90 146 72Z" />,
    head: <><path fill={sand} d="M90 116C80 100 82 78 97 69C94 80 95 96 96 108ZM150 116C160 100 158 78 143 69C146 80 145 96 144 108Z" />{glasses}</>,
  },
  "bacon-essays": {
    skin: straw, coat: dark, sleeve: "#3b241b",
    dress: <><path fill={cream} d="M72 164C70 154 80 150 88 152C94 146 104 146 110 150C116 146 124 146 130 150C136 146 146 146 152 152C160 150 170 154 168 164C172 174 162 180 154 176C146 184 136 182 130 178C124 184 116 184 110 178C104 182 94 184 86 176C78 180 68 174 72 164Z" /><path fill={rust} d="M117 190H123V300H117Z" /></>,
    head: <><path fill={umber} d="M91 108C86 96 86 84 90 76H150C154 84 154 96 149 108C146 100 146 92 144 86H96C94 92 94 100 91 108Z" /><path fill={umber} d="M120 114C110 108 102 116 100 122C108 122 112 122 114 122C112 134 114 148 120 158C126 148 128 134 126 122C128 122 132 122 140 122C138 116 130 108 120 114Z" /><path fill={dark} d="M70 82C80 72 92 76 95 72L100 28C112 20 130 20 140 28L145 72C148 76 160 72 170 82C146 92 94 92 70 82Z" /><path fill={rust} d="M96 64C110 70 130 70 144 64L145 74C130 80 110 80 95 74Z" /></>,
  },
};
/** A book the desk has no portrait for still gets a writer. */
const SOMEONE: Look = {
  skin: straw, coat: rust, sleeve: "#a15334", dress: lapels(cream, umber),
  head: <path fill={umber} d="M90 100C80 66 96 46 120 46C146 46 160 66 150 100C148 84 142 76 120 74C98 76 92 84 90 100Z" />,
};

/** The writer whose line is on the page, holding the book it came from. */
export function Writer({ bookId, cloth, deep, line }: { bookId: string; cloth: string; deep: string; line: string }) {
  const { skin, coat, sleeve, behind, dress, head } = WRITERS[bookId] ?? SOMEONE;
  return (
    <>
      {behind}
      <path fill={coat} d="M34 300V240C34 200 62 180 98 168C108 176 132 176 142 168C178 180 206 200 206 240V300Z" />
      <path fill={skin} d="M106 130H134V166C134 180 106 180 106 166Z" />
      {dress}
      <path fill={skin} d="M91 92C91 54 149 54 149 92V108C149 128 136 148 120 148C104 148 91 128 91 108Z" />
      <path fill={dark} d="M106 98a2.7 2.7 0 1 0 0.100 0ZM134 98a2.7 2.7 0 1 0 0.100 0Z" />
      <path fill="none" stroke={umber} strokeWidth="2" strokeLinecap="round" d="M114 128C118 130.500 122 130.500 126 128" />
      {head}
      <path fill={sleeve} d="M206 300V238C200 226 188 220 178 222L158 226C152 240 152 270 152 300Z" />
      <g transform="rotate(7 176 186)">
        <path fill={cream} d="M155 153H206V217H155Z" />
        <path fill={cloth} d="M150 150H203V215H150Z" />
        <path fill={deep} d="M150 150H157V215H150Z" />
        <path fill="none" stroke={line} strokeWidth="1.4" d="M163 157H197V208H163ZM170 172H190M173 178H187" />
      </g>
      <path fill={skin} d="M154 224C152 212 160 206 168 208C176 204 184 206 186 214C190 222 184 230 174 230H162C158 230 155 228 154 224Z" />
    </>
  );
}

export const INKS = { cream, sand, straw, clay, rust, umber, dark, red };
