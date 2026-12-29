// Original mascot drawings. Each one is a 120x120 SVG built from a shared face
// (eyes that blink, a smile, and an open mouth shown while the tutor speaks).

const INK = "#2b2a33";

function face({ eyeY = 64, eyeDx = 16, mouthY = 82, blush = "#ff9fb0", eye = INK, nose = "" }) {
  const eyes = [-1, 1]
    .map((side) => {
      const x = 60 + side * eyeDx;
      return `<g class="m-eye" style="transform-origin:${x}px ${eyeY}px"><circle cx="${x}" cy="${eyeY}" r="6.5" fill="${eye}"/><circle cx="${x + 2}" cy="${eyeY - 2.5}" r="2.2" fill="#fff"/></g>`;
    })
    .join("");
  return `${eyes}
    <ellipse cx="${60 - eyeDx - 9}" cy="${eyeY + 13}" rx="7" ry="4.5" fill="${blush}" opacity=".75"/>
    <ellipse cx="${60 + eyeDx + 9}" cy="${eyeY + 13}" rx="7" ry="4.5" fill="${blush}" opacity=".75"/>
    ${nose}
    <path class="m-smile" d="M52 ${mouthY} q8 8 16 0" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
    <ellipse class="m-talk" cx="60" cy="${mouthY + 3}" rx="7" ry="6" fill="#7a2e3a" style="transform-origin:60px ${mouthY + 3}px"/>`;
}

const KYRA_INK = "#2A160D";

const DRAWINGS = {
  kyra: () => `<g stroke-linejoin="round" stroke-linecap="round">
    <path d="M27 61 C18 47 8 31 4 17 C3 12 7 9 11 11 C26 18 40 28 49 40 Z" fill="#5A3423" stroke="${KYRA_INK}" stroke-width="2.5"/>
    <path d="M28 53 C22 43 14 32 11 21 C22 27 33 34 41 42 Z" fill="#F0A99A"/>
    <path d="M93 61 C102 47 112 31 116 17 C117 12 113 9 109 11 C94 18 80 28 71 40 Z" fill="#5A3423" stroke="${KYRA_INK}" stroke-width="2.5"/>
    <path d="M92 53 C98 43 106 32 109 21 C98 27 87 34 79 42 Z" fill="#F0A99A"/>
    <path d="M60 34 C81 33 96 47 97 66 C98 80 91 90 81 97 C75 101 67 104 60 104 C53 104 45 101 39 97 C29 90 22 80 23 66 C24 47 39 33 60 34 Z" fill="#5A3423" stroke="${KYRA_INK}" stroke-width="2.5"/>
    <path d="M60 71 C68 71 74 75 78 81 C85 81 91 77 94 71 C96 82 89 91 81 96 C75 100 67 102.5 60 102.5 C53 102.5 45 100 39 96 C31 91 24 82 26 71 C29 77 35 81 42 81 C46 75 52 71 60 71 Z" fill="#E8A566"/>
    <path d="M60 75 C69 75 75 81 75 88 C75 96 68 100 60 100 C52 100 45 96 45 88 C45 81 51 75 60 75 Z" fill="#F6C898"/>
    <path d="M45 42 C51 38 61 37 70 40" fill="none" stroke="#7B4A33" stroke-width="3" opacity=".7"/>
    <path d="M41 51 C43 47 50 47 51 51 C51 55 43 56 41 51 Z" fill="#E8A566"/>
    <path d="M79 51 C77 47 70 47 69 51 C69 55 77 56 79 51 Z" fill="#E8A566"/>
    <ellipse cx="33" cy="83" rx="5.5" ry="3.2" fill="#F0806E" opacity=".6"/>
    <ellipse cx="87" cy="83" rx="5.5" ry="3.2" fill="#F0806E" opacity=".6"/>
    <g class="m-eye" style="transform-origin:60px 67px">
      <path d="M44 56 C50 56 53.5 61 53.5 67 C53.5 73 49.5 77 44 77 C38.5 77 34.5 73 34.5 67 C34.5 61 38 56 44 56 Z" fill="#1A0E09"/>
      <path d="M76 56 C82 56 85.5 61 85.5 67 C85.5 73 81.5 77 76 77 C70.5 77 66.5 73 66.5 67 C66.5 61 70 56 76 56 Z" fill="#1A0E09"/>
      <ellipse cx="44" cy="67.5" rx="7" ry="8" fill="#6B3A1E"/><ellipse cx="76" cy="67.5" rx="7" ry="8" fill="#6B3A1E"/>
      <ellipse cx="44" cy="67.5" rx="4.8" ry="5.8" fill="#120805"/><ellipse cx="76" cy="67.5" rx="4.8" ry="5.8" fill="#120805"/>
      <circle cx="47.5" cy="62.5" r="3.3" fill="#fff"/><circle cx="79.5" cy="62.5" r="3.3" fill="#fff"/>
      <circle cx="40.5" cy="71.5" r="1.6" fill="#fff"/><circle cx="72.5" cy="71.5" r="1.6" fill="#fff"/>
    </g>
    <g class="m-kyra-half" opacity="0">
      <path d="M53 91.500 Q56.500 93.800 60 89.800 Q63.500 93.800 67 91.500 Q65.500 97.500 60 98 Q54.500 97.500 53 91.500 Z" fill="#6E2222" stroke="#1A0E09" stroke-width="1.6"/>
      <path d="M57.500 96 Q60 94.300 62.500 96 Q61.800 97.300 60 97.300 Q58.200 97.300 57.500 96 Z" fill="#F4788F"/>
    </g>
    <g class="m-kyra-wide" opacity="0">
      <path d="M52 91.200 Q56 94 60 89.800 Q64 94 68 91.200 Q67 102 60 103.500 Q53 102 52 91.200 Z" fill="#6E2222" stroke="#1A0E09" stroke-width="1.6"/>
      <path d="M55.500 99.500 Q60 95.500 64.500 99.500 Q63 102.800 60 102.800 Q57 102.800 55.500 99.500 Z" fill="#F4788F"/>
    </g>
    <g class="m-kyra-idle">
      <path d="M56 92.300 Q60 90.200 64 92.300 Q64 100.500 60 100.800 Q56 100.500 56 92.300 Z" fill="#F4788F" stroke="#1A0E09" stroke-width="1.4"/>
      <path d="M60 94 V98" fill="none" stroke="#D9566F" stroke-width="1.2"/>
    </g>
    <path d="M60 86 V89 M60 89 Q56 94 51 91 M60 89 Q64 94 69 91" fill="none" stroke="#1A0E09" stroke-width="2.2"/>
    <path d="M53.5 80 C53.5 76.5 66.5 76.5 66.5 80 C66.5 84 62.5 86.5 60 86.5 C57.5 86.5 53.5 84 53.5 80 Z" fill="#1A0E09"/>
    <ellipse cx="57.5" cy="79.5" rx="2.2" ry="1.1" fill="#fff" opacity=".55"/>
  </g>`,
  fox: () => `
    <path d="M22 46 L30 10 L56 34 Z" fill="#f08a3c"/><path d="M98 46 L90 10 L64 34 Z" fill="#f08a3c"/>
    <path d="M30 38 L33 20 L46 32 Z" fill="#4a3728"/><path d="M90 38 L87 20 L74 32 Z" fill="#4a3728"/>
    <ellipse cx="60" cy="68" rx="42" ry="38" fill="#f08a3c"/>
    <path d="M18 72 Q38 62 60 84 Q82 62 102 72 Q96 106 60 106 Q24 106 18 72 Z" fill="#fff4e6"/>
    ${face({ eyeY: 62, mouthY: 86, nose: `<ellipse cx="60" cy="79" rx="4.5" ry="3.2" fill="${INK}"/>` })}`,
  cat: () => `
    <path d="M20 50 L24 12 L54 34 Z" fill="#8f9bb3"/><path d="M100 50 L96 12 L66 34 Z" fill="#8f9bb3"/>
    <path d="M28 40 L30 22 L44 33 Z" fill="#ffc2cf"/><path d="M92 40 L90 22 L76 33 Z" fill="#ffc2cf"/>
    <ellipse cx="60" cy="68" rx="42" ry="37" fill="#8f9bb3"/>
    <ellipse cx="60" cy="84" rx="20" ry="14" fill="#eef1f7"/>
    <g stroke="${INK}" stroke-width="1.6" stroke-linecap="round" opacity=".55"><path d="M26 78 h-14"/><path d="M27 84 l-13 4"/><path d="M94 78 h14"/><path d="M93 84 l13 4"/></g>
    ${face({ eyeY: 63, mouthY: 84, nose: `<path d="M56 77 h8 l-4 4.5 Z" fill="#ff8fa3"/>` })}`,
  panda: () => `
    <circle cx="26" cy="32" r="16" fill="${INK}"/><circle cx="94" cy="32" r="16" fill="${INK}"/>
    <ellipse cx="60" cy="68" rx="43" ry="38" fill="#fbfbf8"/>
    <ellipse cx="43" cy="64" rx="13" ry="15" fill="${INK}" transform="rotate(18 43 64)"/>
    <ellipse cx="77" cy="64" rx="13" ry="15" fill="${INK}" transform="rotate(-18 77 64)"/>
    ${face({ eyeY: 64, eyeDx: 17, mouthY: 86, eye: "#fff", nose: `<ellipse cx="60" cy="79" rx="4.5" ry="3" fill="${INK}"/>` }).replaceAll('r="2.2" fill="#fff"', `r="3" fill="${INK}"`)}`,
  frog: () => `
    <circle cx="38" cy="36" r="19" fill="#6cc46a"/><circle cx="82" cy="36" r="19" fill="#6cc46a"/>
    <ellipse cx="60" cy="72" rx="44" ry="34" fill="#6cc46a"/>
    <ellipse cx="60" cy="88" rx="28" ry="14" fill="#d9f3c4"/>
    <circle cx="38" cy="36" r="12" fill="#fff"/><circle cx="82" cy="36" r="12" fill="#fff"/>
    ${face({ eyeY: 37, eyeDx: 22, mouthY: 80, blush: "#ffb38a" }).replace(/cy="50" rx="7"/g, 'cy="70" rx="7"')}`,
  bunny: () => `
    <ellipse cx="42" cy="26" rx="11" ry="26" fill="#f6ede6" transform="rotate(-8 42 26)"/><ellipse cx="78" cy="26" rx="11" ry="26" fill="#f6ede6" transform="rotate(8 78 26)"/>
    <ellipse cx="42" cy="28" rx="5" ry="18" fill="#ffc2cf" transform="rotate(-8 42 28)"/><ellipse cx="78" cy="28" rx="5" ry="18" fill="#ffc2cf" transform="rotate(8 78 28)"/>
    <ellipse cx="60" cy="74" rx="40" ry="34" fill="#f6ede6"/>
    ${face({ eyeY: 68, mouthY: 87, nose: `<ellipse cx="60" cy="81" rx="4" ry="3" fill="#ff8fa3"/>` })}`,
  elephant: () => `
    <ellipse cx="19" cy="54" rx="19" ry="26" fill="#9fb4cc"/><ellipse cx="101" cy="54" rx="19" ry="26" fill="#9fb4cc"/>
    <ellipse cx="21" cy="55" rx="11" ry="17" fill="#f4b8c4"/><ellipse cx="99" cy="55" rx="11" ry="17" fill="#f4b8c4"/>
    <ellipse cx="60" cy="62" rx="37" ry="40" fill="#9fb4cc"/>
    <path d="M47 27 q13 -7 26 0" fill="none" stroke="#8aa0ba" stroke-width="3" stroke-linecap="round"/>
    ${
      // The trunk hangs down the middle, so the mouth sits beside it where it stays visible when talking.
      face({ eyeY: 54, eyeDx: 20, mouthY: 84 })
        .replace('d="M52 84 q8 8 16 0"', 'd="M70 85 q6 6 12 0"')
        .replace('cx="60" cy="87" rx="7" ry="6"', 'cx="76" cy="88" rx="6" ry="5.5"')
        .replace("transform-origin:60px 87px", "transform-origin:76px 88px")
    }
    <path d="M59 60 C59 78 61 90 52 93 C46 95 42 91 43 86" fill="none" stroke="#8aa0ba" stroke-width="15" stroke-linecap="round"/>
    <path d="M59 60 C59 78 61 90 52 93 C46 95 42 91 43 86" fill="none" stroke="#9fb4cc" stroke-width="12" stroke-linecap="round"/>
    <path d="M54 68 h10 M54 75 h10 M54.500 82 h9.500" fill="none" stroke="#8aa0ba" stroke-width="1.6" stroke-linecap="round"/>`,
  robot: () => `
    <path d="M60 22 v-12" stroke="#5b6b82" stroke-width="4" stroke-linecap="round"/><circle cx="60" cy="9" r="6" fill="#ffb74d"/>
    <rect x="8" y="56" width="12" height="24" rx="6" fill="#5b6b82"/><rect x="100" y="56" width="12" height="24" rx="6" fill="#5b6b82"/>
    <rect x="18" y="24" width="84" height="80" rx="26" fill="#7fd0d6"/>
    <rect x="28" y="42" width="64" height="50" rx="18" fill="#e9fbfc"/>
    ${face({ eyeY: 62, eyeDx: 15, mouthY: 78, eye: "#22808a" })}`,
};

// Shoulders and chest drawn behind the head, for the video-call view.
const BODIES = {
  kyra: { fill: "#5A3423", belly: "#E8A566", neck: "#e8537a", stroke: KYRA_INK },
  fox: { fill: "#f08a3c", belly: "#fff4e6", neck: "#3aa6a0" },
  cat: { fill: "#8f9bb3", belly: "#eef1f7", neck: "#e25d5d" },
  panda: { fill: INK, belly: "#fbfbf8", neck: "#69b86b" },
  frog: { fill: "#6cc46a", belly: "#d9f3c4", neck: "#f2b33d" },
  bunny: { fill: "#f6ede6", belly: "#ffffff", neck: "#f08a3c" },
  elephant: { fill: "#9fb4cc", belly: "#dbe5f0", neck: "#f2b33d" },
};

function bust(id) {
  if (id === "robot") {
    return `<rect x="24" y="98" width="72" height="80" rx="20" fill="#7fd0d6"/>
      <rect x="38" y="122" width="44" height="34" rx="10" fill="#e9fbfc"/>
      <circle cx="50" cy="139" r="5" fill="#ffb74d"/><circle cx="64" cy="139" r="5" fill="#22808a"/><rect x="72" y="134" width="6" height="10" rx="3" fill="#5b6b82"/>`;
  }
  const b = BODIES[id] ?? BODIES.fox;
  const shape = "M12 178 C12 132 32 102 60 102 C88 102 108 132 108 178 Z";
  // Neckwear is clipped to the body so it never pokes out past the shoulders.
  const clip = `<clipPath id="body-${id}"><path d="${shape}"/></clipPath>`;
  const body = `<path d="${shape}" fill="${b.fill}"/><ellipse cx="60" cy="158" rx="25" ry="34" fill="${b.belly}"/>`;
  const outline = b.stroke ? `<path d="${shape}" fill="none" stroke="${b.stroke}" stroke-width="2.5"/>` : "";
  if (id === "kyra") {
    // A collar with a name tag, sitting right under the chin.
    return `${clip}${body}
    <g clip-path="url(#body-${id})">
      <path d="M20 97 Q60 116 100 97 L100 105.500 Q60 124.500 20 105.500 Z" fill="${b.neck}" stroke="${b.stroke}" stroke-width="1.6"/>
    </g>${outline}
    <circle cx="60" cy="115.500" r="2.200" fill="none" stroke="#B9862B" stroke-width="1.400"/>
    <circle cx="60" cy="122" r="5" fill="#F4C24F" stroke="${b.stroke}" stroke-width="1.600"/>
    <circle cx="58.500" cy="120.500" r="1.300" fill="#FCE7A8"/>`;
  }
  return `${clip}${body}
    <g clip-path="url(#body-${id})">
      <path d="M33 112 Q60 132 87 112 L90 122 Q60 144 30 122 Z" fill="${b.neck}"/>
      <path d="M70 128 l14 20 l-12 3 l-9 -19 Z" fill="${b.neck}"/>
    </g>${outline}`;
}

export const MASCOTS = [
  { id: "kyra", label: "Kyra", defaultName: "Kyra" },
  { id: "fox", label: "Raposa", defaultName: "Pip" },
  { id: "cat", label: "Gato", defaultName: "Mimi" },
  { id: "panda", label: "Panda", defaultName: "Bao" },
  { id: "frog", label: "Sapo", defaultName: "Juno" },
  { id: "bunny", label: "Coelho", defaultName: "Lulu" },
  { id: "elephant", label: "Elefante", defaultName: "Nino" },
  { id: "robot", label: "Robô", defaultName: "Bit" },
];

/** Head only by default; with `bust`, head plus shoulders and chest. */
export function mascotSvg(id, { bust: withBust = false } = {}) {
  const draw = DRAWINGS[id] ?? DRAWINGS.fox;
  const box = withBust ? "0 0 120 172" : "0 0 120 120";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${withBust ? bust(id) : ""}${draw()}</svg>`;
}

/** A still head for use as a CSS background image. */
export function mascotDataUrl(id) {
  const still = mascotSvg(id).replace(/<ellipse class="m-talk"[^>]*\/>/, "");
  return `url("data:image/svg+xml,${encodeURIComponent(still)}")`;
}

// ---------- backgrounds ----------

export const SCENES = [
  { id: "room", label: "Quarto de estudos" },
  { id: "park", label: "Parque" },
  { id: "space", label: "Espaço" },
];

function books(x, y, colors) {
  let out = "";
  let cx = x;
  colors.forEach((color, i) => {
    const w = 22 + ((i * 7) % 12);
    const h = 78 + ((i * 13) % 30);
    out += `<rect x="${cx}" y="${y - h}" width="${w}" height="${h}" rx="3" fill="${color}"/>`;
    cx += w + 3;
  });
  return out;
}

function stars() {
  let out = "";
  // Fixed pseudo-random layout so the sky looks the same on every render.
  for (let i = 0, seed = 7; i < 90; i++) {
    seed = (seed * 9301 + 49297) % 233280;
    const x = (seed / 233280) * 1600;
    seed = (seed * 9301 + 49297) % 233280;
    const y = (seed / 233280) * 640;
    out += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${1 + (i % 3)}" fill="#fff" opacity="${0.35 + (i % 5) * 0.13}"/>`;
  }
  return out;
}

const SCENE_DRAWINGS = {
  room: () => `
    <rect width="1600" height="900" fill="#f4e4d0"/>
    <rect y="640" width="1600" height="260" fill="#e2c7a6"/><rect y="632" width="1600" height="14" fill="#cfae88"/>
    <rect x="120" y="110" width="400" height="380" rx="14" fill="#fff"/>
    <rect x="138" y="128" width="364" height="344" rx="6" fill="#bfe4f7"/>
    <circle cx="430" cy="200" r="34" fill="#ffd66b"/>
    <ellipse cx="250" cy="250" rx="70" ry="26" fill="#fff"/><ellipse cx="300" cy="232" rx="50" ry="24" fill="#fff"/>
    <path d="M138 472 Q230 380 320 430 Q420 380 502 440 V472 Z" fill="#9ed69a"/>
    <rect x="314" y="128" width="12" height="344" fill="#fff"/><rect x="138" y="292" width="364" height="12" fill="#fff"/>
    <path d="M96 96 h110 q-10 220 -70 420 h-40 Z" fill="#e88f8f"/><path d="M544 96 h-110 q10 220 70 420 h40 Z" fill="#e88f8f"/>
    <rect x="80" y="84" width="480" height="18" rx="9" fill="#b98558"/>
    <rect x="1080" y="300" width="420" height="20" rx="6" fill="#b98558"/>
    ${books(1100, 300, ["#e25d5d", "#3aa6a0", "#f2b33d", "#6c7bd9", "#69b86b", "#e88f8f"])}
    <circle cx="1420" cy="250" r="44" fill="#7fb4e0"/><path d="M1384 262 q20 -30 40 -8 q16 -22 34 4" fill="#69b86b"/><rect x="1410" y="286" width="20" height="14" fill="#8a6a4a"/>
    <rect x="1080" y="500" width="420" height="20" rx="6" fill="#b98558"/>
    ${books(1280, 500, ["#6c7bd9", "#f08a3c", "#3aa6a0", "#e25d5d", "#f2b33d"])}
    <path d="M1120 500 l14 -70 h70 l14 70 Z" fill="#d98a5b"/>
    <path d="M1169 432 q-60 -40 -50 -110 q50 30 50 110 Z M1169 432 q60 -50 46 -124 q-52 36 -46 124 Z M1169 432 q-6 -90 6 -150 q28 70 -6 150 Z" fill="#5fae62"/>
    <path d="M70 900 l20 -150 h120 l20 150 Z" fill="#c9764a"/>
    <path d="M150 752 q-110 -60 -100 -200 q90 60 100 200 Z M150 752 q110 -80 80 -230 q-90 80 -80 230 Z M150 752 q-10 -160 10 -270 q50 130 -10 270 Z" fill="#4f9d58"/>`,
  park: () => `
    <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd0f4"/><stop offset="1" stop-color="#e6f7ff"/></linearGradient></defs>
    <rect width="1600" height="900" fill="url(#sky)"/>
    <circle cx="1320" cy="150" r="70" fill="#ffe08a"/>
    <g fill="#fff"><ellipse cx="300" cy="170" rx="110" ry="38"/><ellipse cx="380" cy="140" rx="80" ry="36"/><ellipse cx="980" cy="230" rx="100" ry="32"/><ellipse cx="1050" cy="206" rx="70" ry="30"/></g>
    <path d="M0 620 Q300 470 640 600 T1600 540 V900 H0 Z" fill="#b5e0a6"/>
    <path d="M0 720 Q400 600 800 700 T1600 660 V900 H0 Z" fill="#86cb78"/>
    <g><rect x="190" y="520" width="34" height="180" rx="10" fill="#8a6a4a"/><circle cx="207" cy="470" r="110" fill="#5fae62"/><circle cx="130" cy="520" r="70" fill="#6cbb6e"/><circle cx="290" cy="520" r="74" fill="#6cbb6e"/></g>
    <g><rect x="1370" y="500" width="34" height="190" rx="10" fill="#8a6a4a"/><circle cx="1387" cy="440" r="120" fill="#5fae62"/><circle cx="1300" cy="500" r="74" fill="#6cbb6e"/><circle cx="1470" cy="500" r="78" fill="#6cbb6e"/></g>
    <g>${[80, 330, 470, 1130, 1260, 1520].map((x, i) => `<circle cx="${x}" cy="${790 + (i % 3) * 30}" r="10" fill="${["#ff8fa3", "#ffd66b", "#fff"][i % 3]}"/><circle cx="${x}" cy="${790 + (i % 3) * 30}" r="4" fill="#f2b33d"/>`).join("")}</g>`,
  space: () => `
    <defs><linearGradient id="night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#15123a"/><stop offset="1" stop-color="#43307a"/></linearGradient></defs>
    <rect width="1600" height="900" fill="url(#night)"/>
    ${stars()}
    <circle cx="260" cy="210" r="90" fill="#f3b56a"/><ellipse cx="260" cy="210" rx="160" ry="30" fill="none" stroke="#ffe0a8" stroke-width="12" transform="rotate(-18 260 210)"/>
    <circle cx="1340" cy="180" r="70" fill="#f4f1de"/><circle cx="1370" cy="160" r="62" fill="#221c50"/>
    <ellipse cx="800" cy="980" rx="1100" ry="260" fill="#8d86b8"/>
    <g fill="#756ea3"><ellipse cx="240" cy="820" rx="70" ry="18"/><ellipse cx="1280" cy="800" rx="90" ry="22"/><ellipse cx="1500" cy="870" rx="50" ry="12"/><ellipse cx="80" cy="880" rx="40" ry="10"/></g>`,
};

export function sceneSvg(id) {
  const draw = SCENE_DRAWINGS[id] ?? SCENE_DRAWINGS.room;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice">${draw()}</svg>`;
}
