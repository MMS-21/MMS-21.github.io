(() => {
  const canvas = document.getElementById("paper-ink-ripples");
  if (!canvas) return;
  const corners = document.getElementById("cairo-corners");
  const landmarks = Array.from(corners.querySelectorAll("img"));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const work = document.getElementById("featured-work");
  const about = document.getElementById("about");
  const contact = document.getElementById("connect");
  let visibility = 1;
  let shift = 0;

  function updateCorners() {
    const progress = (section) =>
      Math.max(0, Math.min(1, 1 - section.getBoundingClientRect().top / innerHeight));
    visibility = (1 - progress(work) + progress(about)) * (1 - progress(contact));
    shift = reduced.matches ? 0 : -Math.min(24, scrollY * 0.025);
    corners.style.opacity = String(0.05 * visibility);
    corners.style.transform = `translateY(${shift}px)`;
  }
  updateCorners();
  window.addEventListener("scroll", updateCorners, { passive: true });
  window.addEventListener("resize", updateCorners);
  window.addEventListener("load", updateCorners);
  reduced.addEventListener("change", updateCorners);
  const gl = canvas.getContext("webgl", {
    premultipliedAlpha: true,
    antialias: false,
    preserveDrawingBuffer: true,
  });
  if (!gl) return;
  const VERTEX =
      "\nattribute vec2 position;\nvoid main() {\n  gl_Position = vec4(position, 0.0, 1.0);\n}\n",
    FRAGMENT =
      `
precision highp float;
uniform sampler2D atlas;
uniform vec2 size;
uniform float landmarkVisibility;
uniform float dpr;
uniform float offsetY;
uniform float time;
uniform float rest;
uniform float haze;
uniform float hoverInk;
uniform float activity;
uniform vec2 drift;
uniform vec3 color;
uniform vec3 accent;
uniform vec4 waves[24];
uniform vec4 trail[12];

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float smoothNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float clouds(vec2 p) {
  float v = 0.0;
  float a = 0.55;
  for (int i = 0; i < 4; i++) {
    v += a * smoothNoise(p);
    p = p * 2.02 + vec2(17.1, 9.4);
    a *= 0.5;
  }
  return v;
}

float outline(float kind, float angle, float phase) {
  if (kind < 0.5) return 1.0;
  if (kind < 1.5) {
    float s = sin(angle);
    float c = cos(angle);
    return (2.0 - 2.0 * s + s * sqrt(abs(c)) / (s + 1.4)) * 0.42;
  }
  return 1.0 + 0.14 * sin(3.0 * angle + phase) + 0.08 * sin(5.0 * angle - phase * 1.3);
}

void main() {
  vec2 pixel = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);

  vec2 point = pixel / dpr;

  float ring = 0.0;
  for (int i = 0; i < 12; i++) {
    vec4 a = waves[i * 2];
    vec4 b = waves[i * 2 + 1];
    if (a.w <= 0.0) continue;
    vec2 v = point - a.xy;
    float angle = atan(-v.y, v.x);
    float shape = mix(1.0, outline(b.x, angle, b.z), b.y);
    shape *= 1.0 + 0.07 * sin(3.0 * angle + b.z + b.w) + 0.05 * sin(5.0 * angle - b.z * 1.7 - b.w * 1.3) + 0.03 * sin(9.0 * angle + b.w * 2.1);
    float d = length(v) - a.z * shape;
    float k = d > 0.0 ? d / 10.0 : d / 30.0;
    ring = max(ring, exp(-k * k) * a.w);
  }

  float hover = 0.0;
  for (int i = 0; i < 12; i++) {
    vec4 t = trail[i];
    if (t.w <= 0.0) continue;
    vec2 v = point - t.xy;
    hover += t.w * exp(-dot(v, v) / (2.0 * t.z * t.z));
  }
  hover = min(hover, 1.0);

  mat2 turn = mat2(0.82, 0.57, -0.57, 0.82);
  vec2 q = turn * (point - drift);
  float blob = smoothNoise(vec2(q.x / 140.0, q.y / 80.0) + vec2(time * 0.04, 0.0)) * 0.62
    + smoothNoise(vec2(q.x / 62.0, q.y / 36.0) + vec2(3.7, time * 0.06)) * 0.38;
  float grain = smoothNoise(vec2(q.x / 30.0, q.y / 14.0) + vec2(time * 0.2, 7.3));
  float cloud = blob * (0.82 + 0.24 * grain);
  float mask = pow(smoothstep(0.47 - 0.2 * activity, 0.84, cloud), 2.6);

  float grey = clamp(rest + haze * mask * (1.0 + 0.3 * activity) + hoverInk * hover * (0.6 + 0.4 * mask), 0.0, 1.0);
  float blue = ring * 0.07;
  float alpha = grey + blue - grey * blue;
  vec3 tint = color * grey * (1.0 - blue) + accent * blue;

  vec2 uv = pixel / size - vec2(0.0, offsetY);
  vec4 artwork = texture2D(atlas, uv);
  float reveal = max(0.55 * min(1.0, hover * 2.6), 0.70 * ring);
  float strength = artwork.a * landmarkVisibility * reveal;
  if (uv.y < 0.0 || uv.y > 1.0) strength = 0.0;
  gl_FragColor = vec4(tint + artwork.rgb * strength * (1.0 - alpha),
                      alpha + strength * (1.0 - alpha));
}
`;
  const compile = (type, source) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(s));
    return s;
  };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  const pos = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(pos);
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const u = {};
  for (const name of [
    "atlas",
    "size",
    "landmarkVisibility",
    "dpr",
    "offsetY",
    "time",
    "rest",
    "haze",
    "hoverInk",
    "activity",
    "drift",
    "color",
    "accent",
    "waves",
    "trail",
  ])
    u[name] = gl.getUniformLocation(program, name);
  let dpr = 1,
    waves = [],
    trail = [],
    energy = 0,
    energyAt = 0,
    clock = 0,
    last = 0;
  function uploadLandmarks() {
    const layer = document.createElement("canvas");
    const scale = Math.min(1, 2048 / Math.max(innerWidth, innerHeight));
    layer.width = Math.round(innerWidth * scale);
    layer.height = Math.round(innerHeight * scale);
    const brush = layer.getContext("2d");
    brush.scale(scale, scale);
    for (const image of landmarks) {
      if (image.complete && image.naturalWidth) {
        brush.drawImage(image, image.offsetLeft, image.offsetTop, image.offsetWidth, image.offsetHeight);
      }
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, layer);
  }
  for (const image of landmarks) image.addEventListener("load", uploadLandmarks);
  function resize() {
    const r = { width: innerWidth, height: innerHeight };
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    uploadLandmarks();
    render();
  }
  function spawn(x, y) {
    if (reduced.matches) return;
    const kind = 1 + Math.floor(Math.random() * 2),
      phase = Math.random() * Math.PI * 2;
    for (const [delay, strength] of [
      [0, 1],
      [0.3, 0.55],
    ])
      waves.push({ x, y, at: clock + delay, kind, phase, strength });
    waves = waves.slice(-12);
  }
  function render() {
    const w = new Float32Array(96),
      t = new Float32Array(48);
    waves = waves.filter((p) => clock - p.at < 4);
    waves.forEach((p, i) => {
      const age = clock - p.at;
      if (age <= 0) return;
      const fade =
        Math.min(1, age / 0.05) *
        Math.exp(-Math.max(0, age - 0.4) / 1.3) *
        Math.min(1, (4 - age) / 0.5);
      w.set(
        [
          p.x,
          p.y,
          (560 * age) / (1 + 0.66 * age),
          fade * p.strength,
          p.kind,
          0.12 + 0.5 * Math.min(1, age / 2.2),
          p.phase,
          age * 3,
        ],
        i * 8,
      );
    });
    trail = trail.filter((p) => clock - p.at < 0.7);
    trail.forEach((p, i) => {
      const age = (clock - p.at) / 0.7;
      t.set([p.x, p.y, 40 + 25 * age, 0.3 * (1 - age) ** 2], i * 4);
    });
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1i(u.atlas, 0);
    gl.uniform2f(u.size, canvas.width, canvas.height);
    gl.uniform1f(u.landmarkVisibility, visibility);
    gl.uniform1f(u.dpr, dpr);
    gl.uniform1f(u.offsetY, shift / innerHeight);
    gl.uniform1f(u.time, clock);
    gl.uniform1f(u.rest, 0);
    gl.uniform1f(u.haze, 0.025);
    gl.uniform1f(u.hoverInk, 0.035);
    gl.uniform1f(
      u.activity,
      energy * Math.exp(-Math.max(0, clock - energyAt) / 0.9),
    );
    gl.uniform2f(u.drift, -30 * clock, 12 * clock);
    gl.uniform3f(u.color, 0.3, 0.27, 0.21);
    gl.uniform3f(u.accent, 0.3, 0.35, 0.25);
    gl.uniform4fv(u.waves, w);
    gl.uniform4fv(u.trail, t);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function point(e) {
    return { x: e.clientX, y: e.clientY };
  }
  window.addEventListener("pointermove", (e) => {
    if (reduced.matches) return;
    const p = point(e),
      previous = trail.at(-1);
    if (previous && Math.hypot(p.x - previous.x, p.y - previous.y) < 18) return;
    energy = Math.min(1, energy + 0.15);
    energyAt = clock;
    trail.push({ ...p, at: clock });
    trail = trail.slice(-12);
  });
  window.addEventListener("pointerdown", (e) => {
    const p = point(e);
    spawn(p.x, p.y);
  });
  let animationFrame;
  function tick(now) {
    if (document.hidden || reduced.matches) {
      last = 0;
      return;
    }
    if (last) clock += Math.min((now - last) / 1000, 0.064);
    last = now;
    render();
    animationFrame = requestAnimationFrame(tick);
  }
  function resume() {
    cancelAnimationFrame(animationFrame);
    last = 0;
    if (reduced.matches) {
      gl.clear(gl.COLOR_BUFFER_BIT);
      return;
    }
    if (!document.hidden) animationFrame = requestAnimationFrame(tick);
  }
  window.addEventListener("resize", resize, { passive: true });
  document.addEventListener("visibilitychange", resume);
  reduced.addEventListener("change", resume);
  resize();
  resume();
})();
