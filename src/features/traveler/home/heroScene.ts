import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

export interface HeroSceneHandle {
  show(index: number): void
  destroy(): void
}

const VERT = /* glsl */`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`
const FRAG = /* glsl */`
precision highp float;varying vec2 vUv;
uniform sampler2D tA,tB;uniform float aA,aB,uView,uProg,uTime,uScroll;uniform vec2 uMouse;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),u.x),mix(h(i+vec2(0,1)),h(i+1.),u.x),u.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p*=2.02;a*=.5;}return s;}
vec2 cover(vec2 uv,float img){vec2 s=uView>img?vec2(1.,img/uView):vec2(uView/img,1.);return (uv-.5)*s+.5;}
vec3 samp(sampler2D t,float a,vec2 uv,float z){
  float depth=.15+.85*smoothstep(1.,.0,uv.y);
  vec2 p=uv+uMouse*vec2(.022,.014)*depth;
  p.x+=sin(p.y*18.+uTime*1.4)*.0015*(1.-depth);
  p=(p-.5)/z+.5;
  return texture2D(t,cover(p,a)).rgb;}
void main(){
  float z=1.08+.03*sin(uTime*.12)+uScroll*.12;
  vec3 a=samp(tA,aA,vUv,z), b=samp(tB,aB,vUv,z+.04*(1.-uProg));
  float nz=fbm(vec2(vUv.x*uView,vUv.y)*2.6+uTime*.04);
  float e=uProg*1.35-.2;
  float m=smoothstep(e-.035,e+.035,nz);
  vec3 col=mix(b,a,m);
  float edge=(1.-smoothstep(0.,.045,abs(nz-e)))*step(.002,uProg)*step(uProg,.998);
  col+=vec3(.84,.88,.29)*edge*1.1;
  col*=1.-.35*length((vUv-.5)*vec2(1.,.8));
  col=mix(col,col*vec3(1.03,1.02,.94),.5);
  gl_FragColor=vec4(col,1.);
}`


/** Photo diorama (depth parallax + noise dissolve between slides) with a floating, physically shaded pomelo. */
export function createHeroScene(host: HTMLElement, canvas: HTMLCanvasElement, images: string[], reducedMotion: boolean): HeroSceneHandle | null {
  let renderer: THREE.WebGLRenderer
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }) } catch { return null }
  const small = () => window.innerWidth < 700
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, small() ? 1.5 : 2))
  renderer.autoClear = false
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05

  const loader = new THREE.TextureLoader()
  const aspects = images.map(() => 1.5)
  const textures = images.map((src, i) => {
    const t = loader.load(src, (tt) => { const img = tt.image as HTMLImageElement; aspects[i] = img.width / img.height })
    t.colorSpace = THREE.NoColorSpace
    t.minFilter = THREE.LinearFilter
    return t
  })
  const uniforms = {
    tA: { value: textures[0] }, tB: { value: textures[Math.min(1, textures.length - 1)] },
    aA: { value: 1.5 }, aB: { value: 1.5 }, uView: { value: 1 }, uProg: { value: 0 }, uTime: { value: 0 },
    uMouse: { value: new THREE.Vector2() }, uScroll: { value: 0 },
  }
  const bgMat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false })
  const bgScene = new THREE.Scene(), bgCam = new THREE.Camera()
  const bgGeo = new THREE.PlaneGeometry(2, 2)
  bgScene.add(new THREE.Mesh(bgGeo, bgMat))

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200)
  camera.position.set(0, 0, 20)
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environment = envTex
  scene.environmentIntensity = 0.5

  // pomelo: indexed sphere -> smooth normals; pear shoulder; colour gradient; fine pore bump map
  const segs = small() ? 64 : 128
  const pg = new THREE.SphereGeometry(1, segs, segs)
  const pp = pg.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3()
  const pc = new Float32Array(pp.count * 3)
  const cTop = new THREE.Color('#8FAE2A'), cMid = new THREE.Color('#C8D838'), cBot = new THREE.Color('#E2D44E'), cc = new THREE.Color()
  for (let i = 0; i < pp.count; i++) {
    v.fromBufferAttribute(pp, i)
    const y = v.y
    const r = 1 + (y > 0 ? 0.06 * y : 0) - (y > 0.82 ? (y - 0.82) * 0.9 : 0)
    v.x *= r; v.z *= r; v.y = y > 0 ? y * (1 + 0.2 * y) : y * 0.93
    pp.setXYZ(i, v.x, v.y, v.z)
    const t = (y + 1) / 2
    cc.copy(cBot).lerp(cMid, Math.min(1, t * 1.6)).lerp(cTop, Math.max(0, (t - 0.6) / 0.4)).toArray(pc, i * 3)
  }
  pg.setAttribute('color', new THREE.BufferAttribute(pc, 3))
  pg.computeVertexNormals()
  const bc = document.createElement('canvas'); bc.width = bc.height = 512
  const bx = bc.getContext('2d')
  if (bx) {
    bx.fillStyle = '#808080'; bx.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 9000; i++) { bx.fillStyle = `rgba(40,40,40,${0.25 + Math.random() * 0.35})`; bx.beginPath(); bx.arc(Math.random() * 512, Math.random() * 512, 0.6 + Math.random() * 1.4, 0, 7); bx.fill() }
  }
  const bump = new THREE.CanvasTexture(bc); bump.wrapS = bump.wrapT = THREE.RepeatWrapping; bump.repeat.set(3, 2)
  const peelMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, bumpMap: bump, bumpScale: 0.6, clearcoat: 0.55, clearcoatRoughness: 0.35, sheen: 0.15, sheenColor: new THREE.Color('#F4F7C0'), sheenRoughness: 0.6 })
  const pomelo = new THREE.Group()
  pomelo.add(new THREE.Mesh(pg, peelMat))
  const stemGeo = new THREE.CylinderGeometry(0.035, 0.055, 0.28, 16), stemMat = new THREE.MeshStandardMaterial({ color: '#5B4A2A', roughness: 0.8 })
  const stem = new THREE.Mesh(stemGeo, stemMat); stem.position.y = 1.32; pomelo.add(stem)
  const ls = new THREE.Shape(); ls.moveTo(0, 0); ls.bezierCurveTo(0.42, 0.25, 0.36, 0.95, 0, 1.3); ls.bezierCurveTo(-0.36, 0.95, -0.42, 0.25, 0, 0)
  const lg = new THREE.ShapeGeometry(ls, 24), lp = lg.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < lp.count; i++) { const x = lp.getX(i), y = lp.getY(i); lp.setZ(i, -0.12 * Math.sin((y / 1.3) * Math.PI) - 0.25 * x * x) }
  lg.computeVertexNormals()
  const leafMat = new THREE.MeshPhysicalMaterial({ color: '#3E7A36', side: THREE.DoubleSide, roughness: 0.35, clearcoat: 0.6 })
  const leaf = new THREE.Mesh(lg, leafMat); leaf.position.set(0.03, 1.3, 0.02); leaf.rotation.set(-0.9, 0.5, -1.15); pomelo.add(leaf)
  scene.add(pomelo)

  // pomelo-blossom petals
  const PN = small() ? 160 : 380
  const petalGeo = new THREE.BufferGeometry(), pa = new Float32Array(PN * 3), pspd = new Float32Array(PN)
  for (let i = 0; i < PN; i++) { pa[i * 3] = (Math.random() - 0.5) * 44; pa[i * 3 + 1] = (Math.random() - 0.5) * 24; pa[i * 3 + 2] = Math.random() * 14 - 6; pspd[i] = 0.3 + Math.random() * 0.7 }
  petalGeo.setAttribute('position', new THREE.BufferAttribute(pa, 3))
  const dc = document.createElement('canvas'); dc.width = dc.height = 32
  const dx = dc.getContext('2d'); if (dx) { dx.fillStyle = '#fff'; dx.beginPath(); dx.ellipse(16, 16, 14, 8, 0.6, 0, 7); dx.fill() }
  const petalTex = new THREE.CanvasTexture(dc)
  const petalMat = new THREE.PointsMaterial({ size: 0.16, map: petalTex, transparent: true, depthWrite: false, opacity: 0.85, toneMapped: false })
  scene.add(new THREE.Points(petalGeo, petalMat))

  scene.add(new THREE.HemisphereLight(0xfff6da, 0x2a4a3a, 0.6))
  const sun = new THREE.DirectionalLight(0xffe8b8, 2.4); sun.position.set(-8, 10, 12); scene.add(sun)
  const rim = new THREE.DirectionalLight(0xbfe3ff, 1.2); rim.position.set(10, -2, -6); scene.add(rim)

  let W = 1, H = 1, vh = 1, vw = 1, pomS = 1
  const pom = new THREE.Vector3()
  const resize = () => {
    W = host.clientWidth || 1; H = host.clientHeight || 1
    renderer.setSize(W, H, false)
    camera.aspect = W / H; camera.updateProjectionMatrix()
    uniforms.uView.value = W / H
    vh = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)); vw = vh * camera.aspect
    if (camera.aspect < 0.8) { pom.set(vw * 0.22, vh * 0.26, 0); pomS = vh * 0.055 } else { pom.set(vw * 0.28, vh * 0.17, 0); pomS = vh * 0.085 }
  }

  const m = { x: 0, y: 0, tx: 0, ty: 0 }
  const onPointer = (e: PointerEvent) => { m.tx = (e.clientX / window.innerWidth) * 2 - 1; m.ty = -((e.clientY / window.innerHeight) * 2 - 1) }
  const onTilt = (e: DeviceOrientationEvent) => { if (e.gamma == null || e.beta == null) return; m.tx = Math.max(-1, Math.min(1, e.gamma / 30)); m.ty = Math.max(-1, Math.min(1, -(e.beta - 45) / 40)) }
  window.addEventListener('pointermove', onPointer, { passive: true })
  window.addEventListener('deviceorientation', onTilt, { passive: true })
  window.addEventListener('resize', resize)

  let current = 0
  let trans: { t0: number; d: number } | null = null
  let raf = 0, visible = true, alive = true
  const render = (now: number) => {
    const t = now * 0.001, sp = Math.min(1, Math.max(0, -host.getBoundingClientRect().top / H))
    m.x += (m.tx - m.x) * 0.05; m.y += (m.ty - m.y) * 0.05
    uniforms.uTime.value = t; uniforms.uMouse.value.set(m.x, m.y); uniforms.uScroll.value = sp
    if (trans) {
      const p = Math.min(1, (now - trans.t0) / trans.d)
      uniforms.uProg.value = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2
      if (p >= 1) { uniforms.tA.value = uniforms.tB.value; uniforms.aA.value = uniforms.aB.value; uniforms.uProg.value = 0; trans = null }
    }
    if (!trans) uniforms.aA.value = aspects[current]
    pomelo.position.set(pom.x + m.x * 0.6, pom.y + Math.sin(t * 0.8) * 0.25 + sp * vh * 0.25, pom.z)
    pomelo.scale.setScalar(pomS * (1 + sp * 0.4))
    pomelo.rotation.set(m.y * 0.2, t * 0.3 + m.x * 0.4, Math.sin(t * 0.5) * 0.08)
    for (let i = 0; i < PN; i++) { pa[i * 3 + 1] -= 0.01 * pspd[i] + 0.004; pa[i * 3] += Math.sin(t + i) * 0.005; if (pa[i * 3 + 1] < -12) pa[i * 3 + 1] = 12 }
    petalGeo.attributes.position.needsUpdate = true
    camera.position.x = m.x * 0.4; camera.position.y = m.y * 0.25; camera.lookAt(0, 0, 0)
    renderer.clear(); renderer.render(bgScene, bgCam); renderer.render(scene, camera)
  }
  const loop = (now: number) => { if (!alive) return; render(now); if (visible && !reducedMotion) raf = requestAnimationFrame(loop) }
  const io = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(([e]) => {
    const was = visible; visible = e.isIntersecting
    if (visible && !was && !reducedMotion) raf = requestAnimationFrame(loop)
  }) : null
  io?.observe(host)
  resize()
  render(performance.now())
  if (!reducedMotion) raf = requestAnimationFrame(loop)

  return {
    show(index: number) {
      if (index === current || !textures[index]) return
      uniforms.tA.value = textures[current]; uniforms.aA.value = aspects[current]
      uniforms.tB.value = textures[index]; uniforms.aB.value = aspects[index]
      current = index
      if (reducedMotion) { uniforms.tA.value = textures[index]; uniforms.aA.value = aspects[index]; uniforms.uProg.value = 0; render(performance.now()); return }
      trans = { t0: performance.now(), d: 1700 }
    },
    destroy() {
      alive = false
      cancelAnimationFrame(raf)
      io?.disconnect()
      window.removeEventListener('pointermove', onPointer)
      window.removeEventListener('deviceorientation', onTilt)
      window.removeEventListener('resize', resize)
      textures.forEach((t) => t.dispose()); bump.dispose(); petalTex.dispose(); envTex.dispose(); pmrem.dispose()
      ;[pg, stemGeo, lg, petalGeo, bgGeo].forEach((g) => g.dispose())
      ;[bgMat, peelMat, stemMat, leafMat, petalMat].forEach((mm) => mm.dispose())
      renderer.dispose()
    },
  }
}
