// <shader-bg> — runs the Shadertoy-style liquid-chrome.glsl on a WebGL2 canvas.
// If WebGL2 or the shader fails, nothing is drawn and the CSS behind it shows.
import source from "./liquid-chrome.glsl?raw";

// The shader is expensive, so limit how much work each second takes.
const MAX_PIXELS = 640_000; // drawing buffer size; CSS stretches it to fit
const FPS = 30;

const VERT = `#version 300 es
void main() {
  // One triangle that covers the screen.
  gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
precision highp int;
uniform vec3 iResolution;
uniform float iTime;
uniform int iFrame;
uniform vec4 iMouse;
out vec4 outColor;
${source}
void main() { mainImage(outColor, gl_FragCoord.xy); }`;

class ShaderBg extends HTMLElement {
  connectedCallback() {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false });
    if (!gl) return;
    this.replaceChildren(canvas);
    this._canvas = canvas;
    this._gl = gl;
    this._time = 0;
    this._frameNo = 0;
    this._last = 0;
    this._visible = false;
    this._ready = false;

    const program = gl.createProgram();
    const shaders = [
      [gl.VERTEX_SHADER, VERT],
      [gl.FRAGMENT_SHADER, FRAG],
    ].map(([type, src]) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      return shader;
    });
    gl.linkProgram(program);

    // Where supported, wait for compilation without freezing the page.
    const parallel = gl.getExtension("KHR_parallel_shader_compile");
    const check = () => {
      if (
        parallel &&
        !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)
      ) {
        this._raf = requestAnimationFrame(check);
        return;
      }
      this._raf = 0;
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.warn(
          gl.getProgramInfoLog(program),
          ...shaders.map((s) => gl.getShaderInfoLog(s)),
        );
        canvas.remove();
        return;
      }
      gl.useProgram(program);
      this._u = Object.fromEntries(
        ["iResolution", "iTime", "iFrame"].map((name) => [
          name,
          gl.getUniformLocation(program, name),
        ]),
      );
      this._ready = true;
      this._wake();
    };

    this._reduced = matchMedia("(prefers-reduced-motion: reduce)");
    this._onChange = () => this._wake();
    this._reduced.addEventListener("change", this._onChange);

    this._ro = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = this;
      if (!w || !h) return;
      const scale = Math.min(1, Math.sqrt(MAX_PIXELS / (w * h)));
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      this._resized = true;
      this._wake();
    });
    this._ro.observe(this);

    this._io = new IntersectionObserver(([entry]) => {
      this._visible = entry.isIntersecting;
      this._wake();
    });
    this._io.observe(this);

    check();
  }

  disconnectedCallback() {
    if (!this._gl) return;
    cancelAnimationFrame(this._raf);
    this._raf = 0;
    this._ro.disconnect();
    this._io.disconnect();
    this._reduced.removeEventListener("change", this._onChange);
    this._gl.getExtension("WEBGL_lose_context")?.loseContext();
    this._gl = null;
  }

  _wake() {
    if (this._ready && !this._raf) {
      this._raf = requestAnimationFrame((now) => this._frame(now));
    }
  }

  _frame(now) {
    this._raf = 0;
    if (!this._visible) {
      this._last = 0; // don't jump ahead when scrolled back into view
      return;
    }
    const animate = !this._reduced.matches;
    const elapsed = this._last ? now - this._last : 0;
    // A resize clears the canvas, so redraw then even if a frame isn't due.
    if (this._resized || !this._last || elapsed >= 1000 / FPS - 2) {
      if (animate) this._time += Math.min(elapsed, 100) / 1000;
      this._last = now;
      this._resized = false;
      this._draw();
    }
    if (animate) this._wake();
  }

  _draw() {
    const gl = this._gl;
    const { width, height } = this._canvas;
    gl.viewport(0, 0, width, height);
    gl.uniform3f(this._u.iResolution, width, height, 1);
    gl.uniform1f(this._u.iTime, this._time);
    gl.uniform1i(this._u.iFrame, this._frameNo++);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.dataset.ready = "";
  }
}

if (!customElements.get("shader-bg")) {
  customElements.define("shader-bg", ShaderBg);
}
