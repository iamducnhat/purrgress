// A small pen drawing, at rest until the project changes. The drawing is
// decorative. Progress is still available as text and an accessible meter.
export default function TabbyDrawing({ awake = false }: { awake?: boolean }) {
  return (
    <svg
      className="tb-drawing"
      viewBox="0 0 210 82"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-awake={awake}
    >
      <g className="tb-tail">
        <path
          fill="var(--tb-fur)"
          d="M141 62C171 69 186 55 181 39C177 27 176 17 185 14C196 10 202 24 203 36Q208 80 146 74Z"
        />
        <path
          fill="currentColor"
          stroke="none"
          d="M187 16Q194 12 200 29Q191 25 180 34Q174 17 187 16M182 40Q193 32 203 36L203 45Q193 39 183 47ZM182 52Q191 48 201 54L196 62Q189 54 179 57M175 60Q184 60 188 68L179 71L169 63"
        />
      </g>
      <path
        fill="var(--tb-fur)"
        d="M59 45C76 14 99 7 129 12C156 16 176 33 176 54Q177 73 149 74L61 73Z"
      />
      <path
        fill="currentColor"
        stroke="none"
        d="M77 25Q85 18 91 17Q96 28 110 34Q87 34 77 25M98 14Q105 11 115 12Q114 24 126 33Q109 31 98 14M125 12L141 15Q136 22 140 30Q128 25 125 12M151 19Q159 23 161 28Q155 27 148 32Z"
      />
      <path d="M129 52C136 38 160 39 164 55M139 63Q128 59 122 67Q119 74 131 74M129 70L127 73M137 70L136 73M101 53Q92 66 69 65" />
      <g className="tb-head">
        <path
          fill="var(--tb-fur)"
          d="M21 46Q17 35 21 11Q22 6 28 10L43 23Q53 20 63 23L80 12Q85 8 86 14L85 42C97 68 72 76 51 75C20 75 11 61 21 46Z"
        />
        <path
          fill="currentColor"
          stroke="none"
          d="M24 19L34 27L24 33ZM72 27L82 20L81 34ZM39 24L45 23L43 34Q40 33 39 24M48 22H55L52 37Q49 36 48 22M59 23L65 24L60 33Q57 30 59 23M18 49L28 53L17 54ZM87 49L76 53L89 54Z"
        />
        <path className="tb-closed" d="M32 46Q37 51 42 46M61 46Q66 51 71 46" />
        <g className="tb-awake" fill="currentColor">
          <ellipse cx="37" cy="46" rx="2" ry="3.35" />
          <ellipse cx="66" cy="46" rx="2" ry="3.35" />
        </g>
        <path
          fill="currentColor"
          strokeWidth="1.4"
          d="M48 53Q51 51 55 53Q56 54 52 57Q48 56 48 53"
        />
        <path
          strokeWidth="2"
          d="M52 56Q51 63 45 59M52 56Q53 63 59 59M7 53L26 57M6 64L26 61M79 57L95 54M80 61L95 65"
        />
      </g>
      <path
        fill="var(--tb-fur)"
        d="M50 74Q47 65 32 66Q17 66 17 73C17 81 48 79 50 74ZM58 74Q61 64 77 65Q93 67 91 74C90 81 62 79 58 74Z"
      />
      <path
        strokeWidth="2"
        d="M25 77Q24 74 26 72M32 78Q31 75 33 73M67 77Q66 74 68 72M75 78Q74 74 76 73"
      />
    </svg>
  )
}
