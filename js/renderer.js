// WebGL2 렌더러: 하늘, 그림자 맵, 청크, 생물·입자용 동적 배치
(() => {
  const { H } = Core;
  const M4 = {
    mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
    persp(f, asp, n, r) { const t = 1 / Math.tan(f / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0]); },
    ortho(s, n, f) { return new Float32Array([1 / s, 0, 0, 0, 0, 1 / s, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]); },
    look(e, f, up) { // f: 바라보는 방향
      const n = (v) => { const l = Math.hypot(...v); return v.map((q) => q / l); }, x = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      f = n(f); const s = n(x(f, up)), u = x(s, f), d = (a) => a[0] * e[0] + a[1] * e[1] + a[2] * e[2];
      return new Float32Array([s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -d(s), -d(u), d(f), 1]);
    },
  };
  const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2DArray;precision highp sampler2DShadow;\n';
  const UNPACK = `layout(location=0) in uint a;layout(location=1) in uint b;uniform vec3 uO;uniform float uT;
vec3 wpos(){vec3 p=vec3(float(a&31u),float(a>>5&127u),float(a>>12&31u));if((a>>30&1u)==1u)p.y-=.12;p+=uO;
if((b>>20&1u)==1u)p.xz+=vec2(sin(uT*1.7+p.x+p.z*.7),cos(uT*1.3+p.z))*.07;return p;}
vec3 tuv(){return vec3(float(b>>8&31u),float(b>>13&127u),float(b&255u));}\n`;
  const LIT = `uniform vec3 uSun,uSunC,uAmb,uFogC,uCam;uniform vec2 uFog;uniform float uShOn;uniform mat4 uShM;uniform sampler2DShadow uSh;
float shadow(vec3 p,vec3 n){if(uShOn<.5)return 1.;vec4 q=uShM*vec4(p+n*.07,1.);vec3 s=q.xyz*.5+.5;float e=max(abs(q.x),abs(q.y));if(e>.98||s.z>1.)return 1.;
float r=0.,t=1./2048.;for(int i=0;i<4;i++)r+=texture(uSh,vec3(s.xy+vec2(float(i&1)-.5,float(i>>1)-.5)*t*1.4,s.z-.0006));return mix(r*.25,1.,smoothstep(.8,.98,e));}
vec3 fog(vec3 c,vec3 p){float d=distance(p.xz,uCam.xz);return mix(c,uFogC,smoothstep(uFog.x,uFog.y,max(d,distance(p,uCam)*.8)));}\n`;
  const CHUNK_VS = HEAD + UNPACK + `uniform mat4 uVP;out vec3 vP,vT;flat out int vN;out vec3 vL;
void main(){vP=wpos();vT=tuv();vN=int(a>>17&7u);vL=vec3(float(a>>20&3u)/3.,float(a>>22&15u)/15.,float(a>>26&15u)/15.);gl_Position=uVP*vec4(vP,1.);}`;
  const CHUNK_FS = HEAD + LIT + `uniform sampler2DArray uTex;uniform float uWater,uT;in vec3 vP,vT;flat in int vN;in vec3 vL;out vec4 o;
const vec3 N[7]=vec3[7](vec3(1,0,0),vec3(-1,0,0),vec3(0,1,0),vec3(0,-1,0),vec3(0,0,1),vec3(0,0,-1),vec3(0,1,0));
void main(){vec3 uv=vT;if(uWater>.5)uv.xy+=vec2(sin(uT*.4)*.2,uT*.06);vec4 t=texture(uTex,uv);if(uWater<.5&&t.a<.5)discard;
vec3 n=N[vN];float s=pow(vL.y,1.7),d=vN==6?.75:max(dot(n,uSun),0.);float sh=d>0.&&s>.02?shadow(vP,n):0.;
float side=vN<2?.86:vN>3?.94:vN==3?.72:1.;
vec3 l=s*(uAmb*side+uSunC*d*sh)+pow(vL.z,1.4)*vec3(1.15,.8,.46)+.045;
vec3 c=t.rgb*l*mix(.45,1.,vL.x);float al=1.;
if(uWater>.5){vec3 v=normalize(uCam-vP);float f=pow(1.-abs(dot(v,n)),3.);c=mix(c,uFogC*(.4+.6*s),f*.6);
vec3 h=normalize(v+uSun);c+=uSunC*pow(max(dot(h,normalize(n+vec3(sin(vP.x*2.+uT)*.05,0.,cos(vP.z*2.+uT*1.3)*.05))),0.),120.)*sh*.8;al=mix(.7,.93,f);}
o=vec4(fog(c,vP),al);}`;
  const DEPTH_FS = HEAD + 'uniform sampler2DArray uTex;in vec3 vT;void main(){if(texture(uTex,vT).a<.5)discard;}';
  const CHUNK_DVS = HEAD + UNPACK + 'uniform mat4 uVP;out vec3 vT;void main(){vT=tuv();gl_Position=uVP*vec4(wpos(),1.);}';
  const DYN_IN = 'layout(location=0) in vec3 p;layout(location=1) in vec3 t;layout(location=2) in vec4 c;uniform mat4 uVP;out vec3 vT;';
  const DYN_VS = HEAD + DYN_IN + 'out vec4 vC;out vec3 vP;void main(){vP=p;vT=t;vC=c;gl_Position=uVP*vec4(p,1.);}';
  const DYN_DVS = HEAD + DYN_IN + 'void main(){vT=t;gl_Position=uVP*vec4(p,1.);}';
  // c.a: 하늘빛을 받는 정도. 1보다 크면 스스로 빛난다.
  const DYN_FS = HEAD + LIT + `uniform sampler2DArray uTex;uniform float uHand;in vec3 vT;in vec4 vC;in vec3 vP;out vec4 o;
void main(){vec4 t=texture(uTex,vT);if(t.a<.5)discard;if(vC.a>1.5){o=vec4(uHand>.5?t.rgb*vC.rgb:fog(t.rgb*vC.rgb,vP),1.);return;}
float sh=uHand>.5?.8:shadow(vP,uSun*2.);vec3 l=vC.a*(uAmb+uSunC*.65*sh)+(1.-vC.a)*.2+.05;vec3 c=t.rgb*vC.rgb*l;o=vec4(uHand>.5?c:fog(c,vP),1.);}`;
  const SKY_VS = HEAD + 'out vec2 q;void main(){q=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(q,1.,1.);}';
  const SKY_FS = HEAD + `in vec2 q;out vec4 o;uniform vec3 uF,uR,uU,uS,uTop,uFogC,uCam;uniform float uDay,uT,uCl;
float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){vec3 d=normalize(uF+uR*q.x+uU*q.y);float up=max(d.y,0.);vec3 c=mix(uFogC,uTop,pow(smoothstep(0.,.55,up),.7));
float g=max(dot(d,uS),0.);float low=1.-smoothstep(.0,.45,abs(uS.y));c+=vec3(1.,.42,.25)*pow(g,5.)*low*.45*smoothstep(-.3,.05,uS.y);
float a=acos(clamp(dot(d,uS),-1.,1.));c=mix(c,vec3(1.,.93,.72),smoothstep(.062,.056,a));c+=vec3(1.,.8,.5)*(smoothstep(.012,.0,abs(a-.095))*.35+pow(g,60.)*.25);
vec3 m1=normalize(-uS+vec3(.1,.15,.25)),m2=normalize(-uS+vec3(-.35,-.1,-.3));float nt=1.-uDay;
if(nt>.02&&d.y>-.05){float a1=acos(clamp(dot(d,m1),-1.,1.)),a2=acos(clamp(dot(d,m2),-1.,1.));
vec2 sp=floor(vec2(atan(d.z,d.x)*90.,d.y*110.));float st=step(.9965,h(sp))*(.5+.5*sin(uT*2.+h(sp+3.)*40.));c+=st*nt*step(.02,d.y);
c=mix(c,vec3(.93,.87,1.),smoothstep(.054,.049,a1)*nt);c=mix(c,vec3(.98,.67,.6),smoothstep(.03,.026,a2)*nt);}
if(uCl>.5&&d.y>.03){vec2 p=(uCam.xz+d.xz/d.y*(150.-uCam.y))/11.+vec2(uT*.09,0.);p=floor(p);float n=vn(p*.13)*.65+vn(p*.31+9.)*.35;
float k=smoothstep(.56,.6,n)*smoothstep(.03,.16,d.y);c=mix(c,mix(vec3(.16,.17,.3),vec3(1.,.97,.95),uDay)*mix(1.,.9,smoothstep(.6,.75,n)),k*.85);}
o=vec4(c,1.);}`;

  class Batch { // 위치3 텍스처3 색4
    constructor() { this.f = new Float32Array(10 * 6 * 4096); this.n = 0; }
    reset() { this.n = 0; }
    vert(p, u, v, l, r, g, b, a) {
      if (this.n + 10 > this.f.length) { const q = new Float32Array(this.f.length * 2); q.set(this.f); this.f = q; }
      const f = this.f; let i = this.n; f[i++] = p[0]; f[i++] = p[1]; f[i++] = p[2]; f[i++] = u; f[i++] = v; f[i++] = l; f[i++] = r; f[i++] = g; f[i++] = b; f[i++] = a; this.n = i;
    }
    quad(a, b, c, d, l, col, sh, lit, us = 1, vs = 1) {
      const r = col[0] * sh, g = col[1] * sh, q = col[2] * sh;
      this.vert(a, 0, vs, l, r, g, q, lit); this.vert(b, us, vs, l, r, g, q, lit); this.vert(c, us, 0, l, r, g, q, lit);
      this.vert(a, 0, vs, l, r, g, q, lit); this.vert(c, us, 0, l, r, g, q, lit); this.vert(d, 0, 0, l, r, g, q, lit);
    }
    // 중심과 크기로 상자를 그린다. xf: 점을 변환하는 함수. tex: [위, 옆, 아래] 층
    box(c, s, tex, col, lit, xf) {
      const P = []; for (let i = 0; i < 8; i++) { const p = [c[0] + (i & 1 ? 0.5 : -0.5) * s[0], c[1] + (i & 2 ? 0.5 : -0.5) * s[1], c[2] + (i & 4 ? 0.5 : -0.5) * s[2]]; P.push(xf ? xf(p) : p); }
      this.quad(P[5], P[1], P[3], P[7], tex[1], col, 0.84, lit); this.quad(P[0], P[4], P[6], P[2], tex[1], col, 0.84, lit);
      this.quad(P[6], P[7], P[3], P[2], tex[0], col, 1, lit); this.quad(P[0], P[1], P[5], P[4], tex[2], col, 0.6, lit);
      this.quad(P[4], P[5], P[7], P[6], tex[1], col, 0.93, lit); this.quad(P[1], P[0], P[2], P[3], tex[1], col, 0.93, lit);
    }
  }

  class Renderer {
    constructor(canvas) {
      const gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' });
      if (!gl) throw new Error('이 브라우저에서는 WebGL2를 쓸 수 없습니다.');
      this.gl = gl; this.canvas = canvas; this.live = new Set(); this.batch = new Batch(); this.hand = new Batch(); this.info = { draws: 0, tris: 0, chunks: 0 };
      this.pChunk = this.prog(CHUNK_VS, CHUNK_FS); this.pChunkD = this.prog(CHUNK_DVS, DEPTH_FS);
      this.pDyn = this.prog(DYN_VS, DYN_FS); this.pDynD = this.prog(DYN_DVS, DEPTH_FS); this.pSky = this.prog(SKY_VS, SKY_FS);
      this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
      gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, 16, 16, Tex.names.length, 0, gl.RGBA, gl.UNSIGNED_BYTE, Tex.data); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAX_LEVEL, 3);
      this.sh = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.sh); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 2048, 2048);
      for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      this.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.sh, 0); gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      this.ib = gl.createBuffer(); this.ibN = 0; this.growIndex(8192); this.empty = gl.createVertexArray();
      this.dv = [0, 1].map(() => { const va = gl.createVertexArray(), vb = gl.createBuffer(); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, vb); [[3, 0], [3, 12], [4, 24]].forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, o); }); gl.bindVertexArray(null); return { va, vb }; });
      this.frame = 0; this.shM = null;
    }
    prog(vs, fs) {
      const gl = this.gl, p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); }
      gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
      const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name); }
      return { p, u };
    }
    growIndex(q) {
      if (q <= this.ibN) return; q = Math.max(q, this.ibN * 2); const a = new Uint32Array(q * 6);
      for (let i = 0; i < q; i++) a.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
      const gl = this.gl; gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, a, gl.STATIC_DRAW); this.ibN = q;
    }
    part(old, arr) { // 같은 청크를 다시 만들 때는 버퍼를 재사용한다
      const gl = this.gl, n = arr.length / 8; if (!n) { this.freePart(old); return null; } this.growIndex(n);
      if (!old) { old = { va: gl.createVertexArray(), vb: gl.createBuffer(), n: 0 }; gl.bindVertexArray(old.va); gl.bindBuffer(gl.ARRAY_BUFFER, old.vb); for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribIPointer(i, 1, gl.UNSIGNED_INT, 8, i * 4); } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib); gl.bindVertexArray(null); }
      gl.bindBuffer(gl.ARRAY_BUFFER, old.vb); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW); old.n = n; return old;
    }
    freePart(p) { if (p) { this.gl.deleteVertexArray(p.va); this.gl.deleteBuffer(p.vb); } }
    upload(g, m, cx, cz) { if (!g) { g = { x: cx * 16, z: cz * 16, solid: null, water: null }; this.live.add(g); } g.solid = this.part(g.solid, m.solid); g.water = this.part(g.water, m.water); g.lo = m.lo; g.hi = m.hi; return g; }
    release(g) { if (!g) return; this.freePart(g.solid); this.freePart(g.water); this.live.delete(g); }
    resize(scale) { const c = this.canvas, w = Math.max(1, Math.round(innerWidth * scale)), h = Math.max(1, Math.round(innerHeight * scale)); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } }
    static env(time) {
      const a = time * Math.PI * 2, y = Math.sin(a), l = Math.hypot(1, 0.35), sun = [Math.cos(a) / l, y / l, 0.35 / l], ss = (p, q, v) => { v = Math.max(0, Math.min(1, (v - p) / (q - p))); return v * v * (3 - 2 * v); };
      const day = ss(-0.14, 0.22, y), dusk = 1 - ss(0, 0.45, Math.abs(y)), mix = (p, q, k) => p.map((v, i) => v + (q[i] - v) * k);
      const moon = [-sun[0], -sun[1], sun[2]], k = Math.min(1, Math.abs(y) * 7);
      return { day, sun, light: y > 0 ? sun : moon, sunC: y > 0 ? mix([1.05, 0.58, 0.36], [0.98, 0.9, 0.76], ss(0, 0.5, y)).map((v) => v * k) : [0.13, 0.13, 0.24].map((v) => v * k),
        amb: mix([0.13, 0.14, 0.25], [0.5, 0.55, 0.64], day), top: mix([0.03, 0.035, 0.1], [0.24, 0.5, 0.76], day), fog: mix(mix([0.07, 0.08, 0.17], [0.68, 0.85, 0.88], day), [0.93, 0.6, 0.5], dusk * 0.6 * ss(-0.25, 0.05, y)) };
    }
    render({ cam, time, clock, rd, quality, under }) {
      const gl = this.gl, e = Renderer.env(time), W = this.canvas.width, HH = this.canvas.height, far = rd * 16 + 60, info = this.info; info.draws = info.tris = info.chunks = 0; this.frame++;
      const cp = Math.cos(cam.pitch), f = [-Math.sin(cam.yaw) * cp, Math.sin(cam.pitch), -Math.cos(cam.yaw) * cp], r = [Math.cos(cam.yaw), 0, -Math.sin(cam.yaw)], u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
      const tan = Math.tan(cam.fov * Math.PI / 360), VP = M4.mul(M4.persp(cam.fov * Math.PI / 180, W / HH, 0.08, far * 1.5), M4.look(cam.pos, f, u));
      const fogC = under ? [0.08 + 0.02 * e.day, 0.2 + 0.18 * e.day, 0.32 + 0.24 * e.day] : e.fog, fog = under ? [2, 26] : [rd * 16 * 0.6, rd * 16 * 0.98];
      const list = [...this.live].map((g) => { g.d = Math.hypot(g.x + 8 - cam.pos[0], g.z + 8 - cam.pos[2]); return g; }).filter((g) => g.d < rd * 16 + 24).sort((a, b) => a.d - b.d);
      this.batch.n && this.fill(0, this.batch); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      const shadows = quality > 0 && e.light[1] > 0.06; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
      if (shadows && (quality > 1 || !this.shM || this.frame & 1)) {
        const R = quality > 1 ? 72 : 52, V0 = M4.look([0, 0, 0], e.light.map((v) => -v), [0, 0, 1]), tx = R * 2 / 2048, p = cam.pos, at = (i) => Math.round((V0[i] * p[0] + V0[i + 4] * p[1] + V0[i + 8] * p[2]) / tx) * tx;
        V0[12] = -at(0); V0[13] = -at(1); V0[14] = -(V0[2] * p[0] + V0[6] * p[1] + V0[10] * p[2]); this.shM = M4.mul(M4.ortho(R, -170, 170), V0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, 2048, 2048); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); gl.disable(gl.CULL_FACE);
        gl.useProgram(this.pChunkD.p); gl.uniformMatrix4fv(this.pChunkD.u.uVP, false, this.shM); gl.uniform1f(this.pChunkD.u.uT, clock); for (const g of list) if (g.d < R * 1.45 + 12 && g.solid) this.draw(this.pChunkD, g, g.solid);
        if (this.batch.n) { gl.useProgram(this.pDynD.p); gl.uniformMatrix4fv(this.pDynD.u.uVP, false, this.shM); gl.bindVertexArray(this.dv[0].va); gl.drawArrays(gl.TRIANGLES, 0, this.batch.n / 10); }
        gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      gl.viewport(0, 0, W, HH); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.useProgram(this.pSky.p); const s = this.pSky.u, asp = W / HH;
      gl.uniform3fv(s.uF, f); gl.uniform3fv(s.uR, r.map((v) => v * tan * asp)); gl.uniform3fv(s.uU, u.map((v) => v * tan)); gl.uniform3fv(s.uS, e.sun); gl.uniform3fv(s.uTop, under ? fogC : e.top); gl.uniform3fv(s.uFogC, fogC); gl.uniform3fv(s.uCam, cam.pos); gl.uniform1f(s.uDay, e.day); gl.uniform1f(s.uT, clock); gl.uniform1f(s.uCl, under ? 0 : 1);
      gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.sh);
      const common = ({ p, u: q }, m) => { gl.useProgram(p); gl.uniformMatrix4fv(q.uVP, false, m); gl.uniform3fv(q.uSun, e.light); gl.uniform3fv(q.uSunC, e.sunC); gl.uniform3fv(q.uAmb, e.amb); gl.uniform3fv(q.uFogC, fogC); gl.uniform3fv(q.uCam, cam.pos); gl.uniform2fv(q.uFog, fog); gl.uniform1f(q.uShOn, shadows ? 1 : 0); if (this.shM) gl.uniformMatrix4fv(q.uShM, false, this.shM); gl.uniform1i(q.uSh, 1); gl.uniform1i(q.uTex, 0); gl.uniform1f(q.uT, clock); };
      // 프러스텀 컬링
      const row = (i) => [VP[i], VP[i + 4], VP[i + 8], VP[i + 12]], w = row(3), planes = [0, 1].flatMap((i) => { const q = row(i); return [w.map((v, k) => v + q[k]), w.map((v, k) => v - q[k])]; });
      const vis = list.filter((g) => planes.every((p) => p[0] * (g.x + (p[0] > 0 ? 16 : 0)) + p[1] * (p[1] > 0 ? g.hi : g.lo) + p[2] * (g.z + (p[2] > 0 ? 16 : 0)) + p[3] > 0)); info.chunks = vis.length;
      common(this.pChunk, VP); gl.uniform1f(this.pChunk.u.uWater, 0); gl.enable(gl.CULL_FACE); for (const g of vis) if (g.solid) this.draw(this.pChunk, g, g.solid);
      gl.disable(gl.CULL_FACE); if (this.batch.n) { common(this.pDyn, VP); gl.uniform1f(this.pDyn.u.uHand, 0); gl.bindVertexArray(this.dv[0].va); gl.drawArrays(gl.TRIANGLES, 0, this.batch.n / 10); info.draws++; }
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); common(this.pChunk, VP); gl.uniform1f(this.pChunk.u.uWater, 1); for (let i = vis.length - 1; i >= 0; i--) if (vis[i].water) this.draw(this.pChunk, vis[i], vis[i].water); gl.disable(gl.BLEND);
      if (this.hand.n) { this.fill(1, this.hand); gl.clear(gl.DEPTH_BUFFER_BIT); common(this.pDyn, M4.persp(1.1, asp, 0.02, 10)); gl.uniform1f(this.pDyn.u.uHand, 1); gl.bindVertexArray(this.dv[1].va); gl.drawArrays(gl.TRIANGLES, 0, this.hand.n / 10); }
      gl.bindVertexArray(null);
    }
    fill(i, b) { const gl = this.gl; gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, this.dv[i].vb); gl.bufferData(gl.ARRAY_BUFFER, b.f.subarray(0, b.n), gl.DYNAMIC_DRAW); }
    draw(p, g, part) { const gl = this.gl; gl.uniform3f(p.u.uO, g.x, 0, g.z); gl.bindVertexArray(part.va); gl.drawElements(gl.TRIANGLES, part.n * 6, gl.UNSIGNED_INT, 0); this.info.draws++; this.info.tris += part.n * 2; }
  }
  globalThis.Gfx = { Renderer, Batch, M4 };
})();
