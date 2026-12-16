// The illustration uses the same fictitious résumé as the linked sample report.
declare const __EVAL_SAMPLE_SCORE__:number;
export function EvalArtwork() {
  return (
    <svg
      className="eval-art"
      viewBox="0 0 610 502"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <pattern id="dots" width="19" height="19" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.25" fill="#c9cdd0" />
        </pattern>
        <linearGradient id="glow" x2="1" y2="1">
          <stop stopColor="#fff8dc" />
          <stop offset="1" stopColor="#ffe4a0" />
        </linearGradient>
        <filter id="lift" x="-40%" y="-40%" width="180%" height="200%">
          <feDropShadow
            dx="0"
            dy="12"
            stdDeviation="13"
            floodColor="#182c49"
            floodOpacity=".13"
          />
        </filter>
        <path id="glint" d="M0-21Q3-3 18 0Q3 3 0 21Q-3 3-18 0Q-3-3 0-21Z" />
      </defs>
      <rect
        x="30"
        y="54"
        width="565"
        height="404"
        fill="url(#dots)"
        opacity=".64"
      />
      <circle cx="324" cy="249" r="193" fill="url(#glow)" />
      <circle cx="324" cy="249" r="221" stroke="#c2cbd3" />
      <path
        d="M54 314c46-58 174-130 326-167s204-10 183 30c-44 87-420 238-510 175"
        stroke="#a0aec1"
        strokeDasharray="5 6"
      />
      <g filter="url(#lift)">
        <rect
          x="175"
          y="59"
          width="291"
          height="371"
          rx="10"
          stroke="#8598ac"
          strokeWidth="1.5"
          fill="#fffdf6"
          transform="rotate(9 320 244)"
        />
        <g transform="rotate(-6 312 247)">
          <rect
            x="158"
            y="48"
            width="298"
            height="388"
            rx="10"
            fill="white"
            stroke="#203956"
            strokeWidth="2"
          />
          <path
            d="M200 64V40a12 12 0 0 1 24 0v38a7 7 0 0 1-14 0V54"
            stroke="#213852"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <g fill="#1c324e" fontWeight="700">
            <text x="185" y="111" fontSize="26">
              花绿青
            </text>
            <text x="185" y="164" fontSize="15">
              实习经历
            </text>
            <text x="185" y="276" fontSize="15">
              项目经历
            </text>
          </g>
          <path d="M185 127H430" stroke="#1c324e" strokeWidth="2" />
          <path
            d="M185 184H391M185 220H345M185 236H418M185 296H311M185 362H296M185 394H415M185 410H379"
            stroke="#c0cbd6"
            strokeWidth="5.5"
          />
          <path
            d="M185 201H360M185 313H302"
            stroke="#a3b4c5"
            strokeWidth="5.5"
          />
          <path
            className="eval-highlight"
            d="M182 329H317"
            stroke="#ffe19a"
            strokeWidth="19"
          />
          <text x="185" y="334" fontSize="13" fontWeight="700" fill="#1b334e">
            P95 延迟为 69 ms
          </text>
          <path d="M182 341H317" stroke="#d08712" strokeWidth="2" />
          <g transform="translate(368 332)">
            {[1, 0.65, 0.32].map((n) => (
              <path
                key={n}
                transform={"scale(" + n + ")"}
                d="M0-52 45-26 45 26 0 52-45 26-45-26Z"
                stroke="#c8d2dc"
                strokeWidth="1.5"
              />
            ))}
            <path d="M0-52V52M-45-26 45 26M-45 26 45-26" stroke="#c8d2dc" />
            <path
              d="M0-38 37-21 45 26 0 31-40 23-31-18Z"
              fill="#ffcf62"
              fillOpacity=".56"
              stroke="#254566"
              strokeWidth="2"
            />
            {[
              [0, -38],
              [37, -21],
              [45, 26],
              [0, 31],
              [-40, 23],
              [-31, -18],
            ].map(([x, y]) => (
              <circle
                key={x}
                cx={x}
                cy={y}
                r="4"
                fill="#254566"
                stroke="white"
              />
            ))}
          </g>
        </g>
      </g>
      <g className="eval-score">
        <circle
          cx="460"
          cy="145"
          r="86"
          fill="#1b304d"
          stroke="white"
          strokeWidth="6"
          filter="url(#lift)"
        />
        <circle cx="460" cy="145" r="71" stroke="#415571" strokeWidth="5" />
        <circle
          className="eval-arc"
          cx="460"
          cy="145"
          r="71"
          stroke="#ffd269"
          strokeWidth="5"
          pathLength="100"
          strokeDasharray={(__EVAL_SAMPLE_SCORE__/112*100)+" 100"}
          transform="rotate(-90 460 145)"
          strokeLinecap="round"
        />
        <text
          x="460"
          y="151"
          fontSize="44"
          letterSpacing="-2"
          fontWeight="750"
          textAnchor="middle"
          fill="white"
        >
          {__EVAL_SAMPLE_SCORE__}
        </text>
        <text x="460" y="178" fill="#ffda7a" fontSize="14" textAnchor="middle">
          示例评分
        </text>
      </g>
      <g className="eval-comment">
        <path d="M150 371Q148 325 194 333" stroke="#c78c25" strokeWidth="2" />
        <circle
          cx="194"
          cy="333"
          r="5"
          fill="#e9a523"
          stroke="white"
          strokeWidth="2"
        />
        <rect
          x="20"
          y="362"
          width="304"
          height="91"
          rx="15"
          fill="white"
          stroke="#e8e5de"
          filter="url(#lift)"
        />
        <g
          transform="translate(41 384)"
          stroke="#925d08"
          strokeWidth="1.8"
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          <path
            d="M0 2Q0 0 2 0H17Q19 0 19 2V12Q19 14 17 14H6L0 19Z"
            fill="#ffdf90"
          />
          <path d="M5 5H14M5 9H10" />
        </g>
        <text x="71" y="400" fill="#1b304d" fontSize="17" fontWeight="700">
          说明延迟的测量范围
        </text>
        <text x="41" y="429" fill="#536882" fontSize="14">
          只算服务端处理，还是到客户端收到消息？
        </text>
      </g>
      <use href="#glint" x="100" y="116" fill="#efa922" />
      <use href="#glint" x="525" y="366" fill="#efa922" />
      <path
        d="M119 80h14m-7-7v14M548 317h16m-8-8v16M68 248h15m-7-7v14"
        stroke="#375572"
        strokeWidth="2.5"
      />
    </svg>
  );
}
