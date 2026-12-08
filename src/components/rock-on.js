// rock-on.js — dependency-free 3D 🤘 hand as a web component.
//
//   import './rock-on.js';            (or load it with a module script tag)
//   <rock-on style="width:48px;height:48px"></rock-on>
//
// Attributes:
//   static      no idle spin (it still headbangs on hover unless reduced motion is on)
//   no-hover    don't headbang on hover
// Size it with CSS. Falls back to the 🤘 emoji when WebGL isn't available.

// ---- Geometry (same proportions as the three.js version) -----------------
const f = (n) => n.toFixed(4);
const v3 = (x, y, z) => `vec3(${f(x)},${f(y)},${f(z)})`;

function fingerGLSL({
  x,
  y = 0.4,
  r,
  lengths,
  splay = 0,
  curl = [0, 0, 0],
  nail = false,
}) {
  let out = "fd=1e9;\n";
  let p = [x, y, 0];
  let c = 0;
  lengths.forEach((len, i) => {
    c += curl[i];
    const dy = Math.cos(c),
      dz = Math.sin(c);
    const dir = [-Math.sin(splay) * dy, Math.cos(splay) * dy, dz];
    const q = p.map((v, k) => v + dir[k] * len);
    const rad = r * (1 - i * 0.04);
    out += `fd=smin(fd,sdCap(p,${v3(...p)},${v3(...q)},${f(rad)}),.012);\n`;
    if (nail && i === lengths.length - 1) {
      const nc = [
        p[0] + dir[0] * len * 0.72,
        p[1] + dir[1] * len * 0.72,
        -rad * 0.62,
      ];
      out += `n=min(n,sdEll(p-${v3(...nc)},${v3(rad * 0.78, rad * 0.98, rad * 0.27)}));\n`;
    }
    p = q;
  });
  return out + "d=smin(d,fd,.035);\n";
}

const CURLED = [1.5, 1.65, 1.15];
const FINGERS =
  fingerGLSL({
    x: -0.33,
    r: 0.125,
    lengths: [0.44, 0.3, 0.22],
    splay: 0.1,
    nail: true,
  }) +
  fingerGLSL({ x: -0.11, r: 0.13, lengths: [0.4, 0.28, 0.21], curl: CURLED }) +
  fingerGLSL({
    x: 0.11,
    r: 0.125,
    lengths: [0.38, 0.27, 0.2],
    curl: CURLED.map((a) => a * 1.02),
  }) +
  fingerGLSL({
    x: 0.33,
    r: 0.11,
    lengths: [0.34, 0.23, 0.18],
    splay: -0.16,
    y: 0.36,
    nail: true,
  });

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform mat3 uRot;
uniform float uBob;
const float F = 3.4;
const vec3 PIV = vec3(0.,-.45,0.);

float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float sdCap(vec3 p,vec3 a,vec3 b,float r){vec3 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h)-r;}
float sdRBox(vec3 p,vec3 b,float r){vec3 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float sdEll(vec3 p,vec3 r){float k0=length(p/r);float k1=length(p/(r*r));return k0*(k0-1.)/k1;}

// returns (distance, material) — material 0 = skin, 1 = nail
vec2 map(vec3 p){
  p.y += .1;
  float d = sdRBox(p, vec3(.31,.31,.02), .19);                    // palm
  vec3 w = p - vec3(.02,-.55,-.01); w.z /= .58;                    // wrist
  float dw = max(sdCap(w, vec3(0.,-.09,0.), vec3(0.,.09,0.), .31)*.58, -.82 - p.y);
  d = smin(d, dw, .08);
  float n = 1e9, fd;
  ${FINGERS}
  // thumb: fleshy pad + three segments laid across the curled fingers
  vec3 q = p - vec3(-.34,-.16,.17);
  float cs = cos(.35), sn = sin(.35);
  q.xy = vec2(cs*q.x - sn*q.y, sn*q.x + cs*q.y);
  d = smin(d, sdEll(q, vec3(.288,.384,.304)), .06);
  d = smin(d, sdCap(p, vec3(-.46,-.16,.20), vec3(-.44,.10,.46), .17), .05);
  d = smin(d, sdCap(p, vec3(-.44,.10,.46), vec3(-.16,.22,.62), .155), .04);
  d = smin(d, sdCap(p, vec3(-.16,.22,.62), vec3(.12,.20,.62), .14), .04);
  n = min(n, sdEll(p - vec3(.05,.21,.735), vec3(.12,.095,.035)));
  return n < d ? vec2(n, 1.) : vec2(d, 0.);
}

vec3 calcNormal(vec3 p){
  vec2 e = vec2(.0015,-.0015);
  return normalize(e.xyy*map(p+e.xyy).x + e.yyx*map(p+e.yyx).x + e.yxy*map(p+e.yxy).x + e.xxx*map(p+e.xxx).x);
}

void main(){
  vec2 uv = (2.*gl_FragCoord.xy - uRes) / uRes.y;
  vec3 ro = vec3(0., .16, 4.6), rd = normalize(vec3(uv, -F));
  // rotate the camera instead of the hand (object space)
  mat3 inv = mat3(uRot[0].x,uRot[1].x,uRot[2].x, uRot[0].y,uRot[1].y,uRot[2].y, uRot[0].z,uRot[1].z,uRot[2].z);
  vec3 o = inv * (ro - PIV - vec3(0.,uBob,0.)) + PIV;
  vec3 r = inv * rd;

  float px = 2. / (uRes.y * F);        // pixel footprint per unit distance
  float t = 3., md = 1e9, mt = t;
  vec2 h = vec2(1e9, 0.);
  bool hit = false;
  for (int i = 0; i < 128; i++) {
    h = map(o + r*t);
    if (h.x < md) { md = h.x; mt = t; }
    if (h.x < max(.0005, px*t*.3)) { hit = true; mt = t; break; }
    if (t > 6.5) break;
    t += h.x * .9;
  }
  float alpha = hit ? 1. : 1. - smoothstep(0., px*mt*1.2, md);
  if (alpha <= 0.) { gl_FragColor = vec4(0.); return; }

  vec3 pos = o + r*mt;
  vec3 nrm = calcNormal(pos);
  float mat = map(pos).y;
  vec3 nw = uRot * nrm;                 // normal back to view space
  vec3 V = -rd;

  vec3 L = normalize(vec3(.55,.75,.6));
  float dif = clamp(dot(nw,L)*.5+.5, 0., 1.);
  float ao = clamp(map(pos+nrm*.06).x/.06, 0., 1.)*.5 + clamp(map(pos+nrm*.15).x/.15, 0., 1.)*.5;
  float rim = pow(1. - max(dot(nw,V),0.), 3.);
  float spec = pow(max(dot(reflect(-L,nw),V),0.), 24.);

  vec3 base = mat > .5 ? vec3(1.,.74,.25) : vec3(1.,.52,.013);     // linear
  vec3 shade = mat > .5 ? vec3(.8,.45,.12) : vec3(.62,.2,.0);
  vec3 col = mix(shade, base, smoothstep(.15,.85,dif));
  col *= .55 + .45*ao;
  col += rim * vec3(1.,.75,.35) * .35 + spec * .18;
  col = pow(col, vec3(1./2.2));
  gl_FragColor = vec4(col*alpha, alpha);
}`;

const VERT = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";

// ---- Rotation helpers ------------------------------------------------------
function rotYXZ(y, x, z) {
  const cy = Math.cos(y),
    sy = Math.sin(y),
    cx = Math.cos(x),
    sx = Math.sin(x),
    cz = Math.cos(z),
    sz = Math.sin(z);
  // R = Ry * Rx * Rz, column-major for GLSL
  const m = [
    cy * cz + sy * sx * sz,
    cx * sz,
    -sy * cz + cy * sx * sz,
    -cy * sz + sy * sx * cz,
    cx * cz,
    sy * sz + cy * sx * cz,
    sy * cx,
    -sx,
    cy * cx,
  ];
  return new Float32Array(m);
}

// ---- Custom element --------------------------------------------------------
// On the server (SSR / Astro frontmatter) there is no HTMLElement, so use a stub
// base class; the element is only registered in the browser.
const Base = typeof HTMLElement === "undefined" ? class {} : HTMLElement;

class RockOn extends Base {
  connectedCallback() {
    if (this._init) {
      // Re-inserted (e.g. moved by Astro's transition:persist): restart observers.
      if (this._gl) {
        this._ro.observe(this);
        this._io.observe(this);
        this._wake();
      }
      return;
    }
    this._init = true;
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>
      :host{display:inline-block;width:48px;height:48px;vertical-align:middle;line-height:1}
      canvas{width:100%;height:100%;display:block}
      span{display:grid;place-items:center;width:100%;height:100%;font-size:calc(min(100%,1em)*.8)}
    </style>`;
    if (!this.hasAttribute("role")) this.setAttribute("role", "img");
    if (!this.hasAttribute("aria-label"))
      this.setAttribute("aria-label", "Rock on hand");

    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
    });
    if (!gl || !this._setup(gl)) {
      const s = document.createElement("span");
      s.textContent = "🤘";
      s.style.fontSize = "80%";
      root.appendChild(s);
      return;
    }
    root.appendChild(canvas);
    this._canvas = canvas;
    this._gl = gl;

    this._reduced = matchMedia("(prefers-reduced-motion: reduce)");
    this._hover = 0; // eases 0→1 while hovered
    this._hovering = false;
    if (!this.hasAttribute("no-hover")) {
      this.addEventListener("pointerenter", () => {
        this._hovering = true;
        this._wake();
      });
      this.addEventListener("pointerleave", () => {
        this._hovering = false;
        this._wake();
      });
    }

    this._ro = new ResizeObserver(() => {
      this._resize();
      this._wake();
    });
    this._ro.observe(this);
    this._io = new IntersectionObserver(([e]) => {
      this._visible = e.isIntersecting;
      this._wake();
    });
    this._io.observe(this);
    this._t0 = performance.now();
    this._resize();
    this._wake();
  }

  disconnectedCallback() {
    this._ro?.disconnect();
    this._io?.disconnect();
    cancelAnimationFrame(this._raf);
    this._raf = 0;
  }

  _setup(gl) {
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.warn(gl.getShaderInfoLog(s));
        return null;
      }
      return s;
    };
    const vs = sh(gl.VERTEX_SHADER, VERT),
      fs = sh(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return false;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this._u = {
      res: gl.getUniformLocation(prog, "uRes"),
      rot: gl.getUniformLocation(prog, "uRot"),
      bob: gl.getUniformLocation(prog, "uBob"),
    };
    return true;
  }

  _resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(this.clientWidth * dpr));
    const h = Math.max(1, Math.round(this.clientHeight * dpr));
    if (this._canvas.width !== w || this._canvas.height !== h) {
      this._canvas.width = w;
      this._canvas.height = h;
      this._dirty = true;
    }
  }

  _animated() {
    const idle = !this.hasAttribute("static");
    return (
      this._visible !== false &&
      !this._reduced.matches &&
      (idle || this._hovering || this._hover > 0.001)
    );
  }

  _wake() {
    if (!this._raf) this._raf = requestAnimationFrame((t) => this._frame(t));
  }

  _frame(now) {
    this._raf = 0;
    const gl = this._gl;
    const t = (now - this._t0) / 1000;
    const anim = this._animated();
    this._hover +=
      ((this._hovering && !this._reduced.matches ? 1 : 0) - this._hover) * 0.15;

    const idle = anim && !this.hasAttribute("static") ? 1 : 0;
    const bang = Math.sin(t * 10);
    const yaw = -0.35 + idle * t * 1.5; // full turn every ~4.2s
    const pitch = 0.08 + this._hover * Math.max(0, bang) * 0.25;
    const roll = idle * Math.sin(t * 0.7) * 0.06 + this._hover * bang * 0.16;
    const bob = this._hover * Math.abs(bang) * 0.08;

    gl.viewport(0, 0, this._canvas.width, this._canvas.height);
    gl.uniform2f(this._u.res, this._canvas.width, this._canvas.height);
    gl.uniformMatrix3fv(this._u.rot, false, rotYXZ(yaw, pitch, roll));
    gl.uniform1f(this._u.bob, bob);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this._dirty = false;

    if (anim) this._wake();
  }
}

if (typeof customElements !== "undefined" && !customElements.get("rock-on")) {
  customElements.define("rock-on", RockOn);
}
export default RockOn;
