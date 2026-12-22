/**
 * Étape 1 du dessin 2D des Bouilles : photographie de face les pièces 3D du site (coiffures, barbes, moustaches),
 * sans perspective, en passes techniques (ombre, sillons, reflet, profondeur). L'étape 2 (decalque.py) les vectorise.
 *
 *   npx vite --port 5199 &
 *   node tools/bouille/rendus.cjs <dossier temporaire> [adresse du site en développement]
 */
const { chromium } = require('playwright');
const fs = require('fs');
const [, , out, base = 'http://127.0.0.1:5199/'] = process.argv;
if (!out) throw new Error('Dossier de sortie manquant');
fs.mkdirSync(out, { recursive: true });

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error(e.message));
  page.on('console', (m) => m.type() === 'error' && console.error(m.text().slice(0, 600)));
  await page.goto(base + '#/settings');
  await page.waitForTimeout(500);
  await page.exposeFunction('save', (name, url) => fs.writeFileSync(`${out}/${name}.png`, Buffer.from(url.split(',')[1], 'base64')));
  const silhouettes = await page.evaluate(async () => {
    const V = await import('/src/bouille/v2.ts');
    const M = await import('/src/bouille/model.ts');
    const S = 1600, HALF = 1.95, CY = -0.25;
    const { THREE, r, c, scene } = V.devRenderer(S);
    r.setPixelRatio(1);
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.setClearColor(0, 0);
    const v2 = new V.BouilleV2();
    scene.add(v2.root);
    const cam = new THREE.OrthographicCamera(-HALF, HALF, CY + HALF, CY - HALF, 0.1, 20);
    cam.position.set(0, 0, 10);
    cam.updateMatrixWorld();
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { ...v2.u, uMode: { value: 0 } },
      vertexShader: `attribute vec4 color; varying vec4 vC; varying vec3 vN; varying vec3 vS; varying float vZ; uniform mat4 uShadowM;
        void main(){ vC=color; vN=normalize(normalMatrix*normal); vec4 w=modelMatrix*vec4(position,1.0);
        vS=(uShadowM*vec4(w.xyz+normalize(mat3(modelMatrix)*normal)*0.035,1.0)).xyz*0.5+0.5; vZ=w.z; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform vec3 uLight; uniform sampler2D uShadowT; uniform int uMode; varying vec4 vC; varying vec3 vN; varying vec3 vS; varying float vZ;
        void main(){
          if(uMode==1){ float q=clamp((vZ+2.0)/4.0,0.0,1.0)*255.0; gl_FragColor=vec4(floor(q)/255.0,fract(q),0.0,1.0); return; }
          vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n;
          float s=0.0; for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++) s+=step(vS.z-0.0035,texture2D(uShadowT,vS.xy+vec2(float(i),float(j))*0.0016).r);
          float k=gl_FrontFacing?smoothstep(-0.02,0.16,dot(n,normalize(uLight))):0.0;
          k*=smoothstep(0.35,0.85,vC.g)*mix(0.45,1.0,s/9.0);
          float g=smoothstep(0.93,0.98,dot(n,normalize(normalize(vec3(-0.28,0.86,0.42))+vec3(0.0,0.0,1.0))));
          gl_FragColor=vec4(k,1.0-vC.b,g*k,1.0); }`,
    });
    const parts = {};
    v2.root.traverse((o) => { if (o.isMesh && o.name) parts[o.name] = o; });
    /** Rend seulement les pièces nommées */
    const shoot = async (names, mode, file) => {
      const saved = [];
      v2.root.traverse((o) => {
        if (!o.isMesh) return;
        saved.push([o, o.visible, o.material]);
        o.material = mat;
      });
      const keep = new Set(names);
      for (const [o] of saved) o.visible = keep.has(o.name) && (o.geometry.getAttribute('position')?.count ?? 0) > 0 && saved.find((x) => x[0] === o)[1];
      // Les contours sont des enfants sans nom : cachés ; les groupes restent visibles
      mat.uniforms.uMode.value = mode;
      r.setRenderTarget(null);
      r.clear();
      r.render(scene, cam);
      await window.save(file, c.toDataURL('image/png'));
      for (const [o, vis, m] of saved) (o.visible = vis), (o.material = m);
    };
    const base = M.defaultBouille();
    base.face.s = 0;
    const jobs = [];
    for (let i = 1; i < M.COUNT.hair; i++) jobs.push(['hair', i]);
    for (let i = 3; i < M.COUNT.beard; i++) jobs.push(['beard', i]);
    for (let i = 1; i < M.COUNT.must; i++) jobs.push(['must', i]);
    let first = true;
    for (const [cat, i] of jobs) {
      const b = structuredClone(base);
      b.hair.s = 0;
      b[cat].s = i;
      await v2.set(b);
      const mesh = parts[cat] ?? v2.root.getObjectByName(cat);
      if (!mesh.visible) continue;
      v2.castShadows(r, scene, cam);
      if (first) {
        await shoot(['head', 'ears'], 1, 'z-tete');
        await shoot(['torso', 'arm_L', 'arm_R'], 1, 'z-corps');
        first = false;
      }
      await shoot([cat], 0, `${cat}-${i}`);
      await shoot([cat], 1, `z-${cat}-${i}`);
    }
    // Contour de chaque forme de tête vu de face : rayon tous les 5° (0 = vers la droite, sens direct)
    const all = [];
    for (let k = 0; k < V.HEAD_COUNT; k++) {
      const b = structuredClone(base);
      b.face.s = k;
      b.hair.s = 0;
      await v2.set(b);
      const pos = v2.root.getObjectByName('head').geometry.getAttribute('position');
      const N = 72, R = new Array(N).fill(0);
      for (let a = 0; a < N; a++) {
        const cx = Math.cos((a * Math.PI) / 36), cy = Math.sin((a * Math.PI) / 36);
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i), y = pos.getY(i);
          const t = x * cx + y * cy;
          if (t > R[a] && Math.abs(x * cy - y * cx) < 0.03 * t) R[a] = t;
        }
      }
      all.push(R);
    }
    return all;
  });
  fs.writeFileSync(`${out}/tetes.json`, JSON.stringify(silhouettes));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
