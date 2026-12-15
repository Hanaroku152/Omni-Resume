export function honorIcon(i, rare, symbol, reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, count = 1) {
  const stacked = Number.isSafeInteger(count) && count > 1;
  const quantity = count > 99 ? "99+" : "×" + count;
  const g = "url(#gold" + i + ")";
  const path = {
    grade: "M32 38L50 30L68 38L50 46ZM39 42V51Q50 58 61 51V42M67 39V51",
    scholarship: "M37 29H63V50H37ZM43 35H57M43 40H49M54 46a5 5 0 1 0 10 0a5 5 0 1 0-10 0M56 51L54 59L59 56L63 59L62 51",
    work: "M38 52V32L53 27V52M53 36H62V52M34 52H66M43 36H47M43 41H47M43 46H47M57 41H58M57 46H58",
    star: "M50 26L54 35L64 36L56 43L58 53L50 48L42 53L44 43L36 36L46 35Z",
    code: "M43 35V47M43 44Q58 44 58 36M39 31a4 4 0 1 0 8 0a4 4 0 1 0-8 0M39 51a4 4 0 1 0 8 0a4 4 0 1 0-8 0M54 32a4 4 0 1 0 8 0a4 4 0 1 0-8 0",
    school: "M36 36L50 28L64 36ZM40 40V50M47 40V50M54 40V50M61 40V50M36 54H64",
    cup: "M42 29H58V38Q58 47 50 47Q42 47 42 38ZM42 32H36Q36 42 43 42M58 32H64Q64 42 57 42M50 47V54M44 54H56",
    paper: "M40 28H54L61 35V54H40ZM54 28V35H61M45 41H56M45 47H54",
    product: "M37 33L50 27L63 33V48L50 55L37 48ZM37 33L50 40L63 33M50 40V55",
    share: "M36 37H43L60 29V52L43 45H36ZM40 45L44 54H49L46 46M64 37V44",
    patent: "M44 46C30 27 66 22 58 42L55 46ZM45 50H55M47 54H53",
    plan: "M40 54V28L60 33L40 41M46 48L51 53L62 42",
  }[symbol];
  let leaves = "";
  for (let k = 0; k < 8; k++)
    leaves +=
      '<path transform="rotate(' +
      (-14 + k * 14) +
      ' 50 41)" d="M14 42Q7 37 10 30Q16 35 14 42M14 42Q20 38 19 33Q14 36 14 42"/>';
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="gold${i}" x2=".85" y2="1"><stop stop-color="#ae6913"/><stop offset=".23" stop-color="#ffe29a"/><stop offset=".46" stop-color="#fff3c4"/><stop offset=".65" stop-color="#d79529"/><stop offset=".82" stop-color="#ffdf88"/><stop offset="1" stop-color="#a45d09"/></linearGradient></defs>
${stacked ? `<g transform="translate(${count >= 3 ? -6 : -4} 0)">
${count >= 3 ? `<use href="#medal${i}" transform="translate(67 50) rotate(16) scale(.84) translate(-50 -41)" style="filter:brightness(.86)"/>` : ""}
<use href="#medal${i}" transform="translate(60 45) rotate(8) scale(.92) translate(-50 -41)" style="filter:brightness(.94)"/>` : ""}
<g id="medal${i}">
<g fill="#203855" stroke="${rare ? "#db9f36" : "#203855"}" stroke-width="2"><path d="M35 54L23 88L35 83L41 93L52 59M65 54L77 88L65 83L59 93L48 59"/></g>
<g fill="${g}" stroke="#bc8129" stroke-width=".7">
${rare ? "<g>" + leaves + '</g><g transform="translate(100) scale(-1 1)">' + leaves + '</g><path d="M39 14L36 4L45 9L50 1L55 9L64 4L61 14Z"/>' : ""}
<circle cx="50" cy="41" r="30"/><circle cx="50" cy="41" r="26" fill="${rare ? "#19304d" : "#ffedbf"}"/><circle cx="50" cy="41" r="23" fill="none" stroke="${rare ? "#ffda79" : "#c69748"}" stroke-dasharray="1 2"/>
<path d="${path}" fill="${rare ? g : "none"}" stroke="${rare ? "#ffdd84" : "#89551b"}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/></g>
</g>
${rare && !reduce && !stacked ? '<path fill="#ffd05a" d="M82 4L84 12L91 14L84 16L82 24L80 16L73 14L80 12Z"><animate attributeName="opacity" values="0;1;0;1" dur="1.6s"/></path>' : ""}
${stacked ? `</g><g class="medal-count">
<text x="97" y="${rare ? 11 : 15}" text-anchor="end" fill="#996628" font-family="system-ui,sans-serif" font-weight="500" font-size="${count > 9 ? 11 : 13}">${quantity}</text></g>` : ""}</svg>`;
}

