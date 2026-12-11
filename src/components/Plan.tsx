import s from "../app/page.module.css";

export default function Plan() {
  return (
    <>
      <h2>Sample layout</h2>
      <div className={s.plan}>
        <svg
          viewBox="0 0 440 380"
          role="img"
          aria-label="Illustrative living room plan with a sectional sofa and an unverified door swing"
        >
          <defs>
            <pattern
              id="rug"
              width="5"
              height="5"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <path stroke="#d9d3c3" d="M0 0V5" />
            </pattern>
          </defs>
          <g stroke="#708980" fill="none">
            <path d="M66 46V24m308 22V24M66 34h122m64 0h122M55 58H34m21 264H34M43 58v102m0 60v102" />
            <path d="m62 38 8-8m300 8 8-8M39 62l8-8m-8 272 8-8" />
          </g>
          <g fill="#3a5a51" textAnchor="middle" fontSize="14">
            <text x="220" y="39">
              4.2 m
            </text>
            <text transform="translate(48 190) rotate(-90)">3.6 m</text>
          </g>
          <path d="M66 58H374V322H66Z" fill="#fffef8" />
          <path
            d="M290 322H66V58H374V322H359"
            stroke="#314e46"
            strokeWidth="7"
            fill="none"
          />
          <path d="M370 124v104" stroke="#f7fffd" strokeWidth="12" />
          <path d="M370 124v104m6-104v104m-6-52h6" stroke="#55756d" />
          <rect
            x="126"
            y="106"
            width="187"
            height="153"
            fill="url(#rug)"
            stroke="#d0c9b6"
          />
          <g fill="#c1d9ce" stroke="#326557" strokeWidth="1.5">
            <rect x="87" y="75" width="242" height="67" rx="7" />
            <rect x="87" y="90" width="72" height="106" rx="6" />
            <rect x="99" y="88" width="58" height="106" rx="5" />
            {[159, 212, 265].map((x) => (
              <rect key={x} x={x} y="88" width="52" height="51" rx="5" />
            ))}
            <rect x="99" y="76" width="218" height="14" rx="5" />
            <path d="M158 77v12m54-12v12m53-12v12" />
            <rect
              x="110"
              y="94"
              width="26"
              height="25"
              rx="5"
              transform="rotate(14 123 106)"
              fill="#e8f0e9"
            />
            <rect
              x="283"
              y="96"
              width="26"
              height="25"
              rx="5"
              transform="rotate(-16 296 108)"
              fill="#e8f0e9"
            />
          </g>
          <g fill="#eee2cb" stroke="#977e5d">
            <rect x="187" y="167" width="97" height="48" rx="23" />
            <path d="M132 296h119v19H132zM142 302h99v5h-99z" />
            <circle cx="252" cy="190" r="9" fill="#fffaf0" />
            <path d="m208 178 19 4-4 21-19-4z" fill="#fffaf0" />
          </g>
          <g transform="translate(100 262)" fill="#b3c9a4" stroke="#527657">
            <circle r="15" />
            {Array.from({ length: 8 }, (_, i) => (
              <ellipse
                key={i}
                cy="-11"
                rx="6"
                ry="13"
                transform={`rotate(${i * 45})`}
              />
            ))}
          </g>
          <path
            d="M359 322h-69a69 69 0 0 1 69-69Z"
            fill="#fff2d9"
            stroke="#b36b24"
            strokeWidth="1.6"
            strokeDasharray="5 4"
          />
          <path d="M359 322v-69" stroke="#b36b24" strokeWidth="3" />
          <text
            x="325"
            y="347"
            textAnchor="middle"
            fill="#945116"
            fontSize="13"
          >
            Entry
          </text>
        </svg>
      </div>
      <div className={s.legend}>
        <span>Sectional sofa</span>
        <span>Check access</span>
      </div>
      <small>
        Illustrative only · Chaise position and doorway width unconfirmed
      </small>
    </>
  );
}
