# Legacy map: `index.html`

Line numbers refer to the file at commit `6cd2716`. Read slices with
`sed -n 'A,Bp' index.html | cut -c1-400`. Never read the whole file.

## Do not read (vendored / binary)

| Lines | What |
|---|---|
| 14–16 | inline icons (base64) |
| 798–804 | three.js r128, minified (line 803 is ~600 KB) |
| 805–4436 | GLTFLoader (three.js examples) |
| 4437 | `window.__BODY_GLB__`: fallback body mesh as base64 (~850 KB) |

## Markup and style

| Lines | What |
|---|---|
| 17–469 | CSS |
| 471–786 | HTML: splash, login, patient list (`#pts`), onboarding (`#onb`), app views `#view-{home,historico,cond,exames,ciclo,humor,perfil,avatar}` |
| 4438–4440 | Firebase compat SDK 12.19 from gstatic |

## Application code (4441–8610, one IIFE)

| Lines | Area | Key symbols |
|---|---|---|
| 4441–4480 | state model | `DEF` (5 systems), `SYS`, `profile`, `clinical`, `exams`; localStorage keys |
| 4483–4535 | skin, age, BMI, BMI-based cardio risk | `skinColor`, `calcImc`, `cardioRisk` (heuristic, not a validated score), `bodyParams` |
| 4536–4640 | old procedural avatar, legend | `addBody`, `buildLegend` |
| 4642–4685 | navigation | `show(v)`, history pushState |
| 4686–5063 | Firebase auth + sync + login diagnostics | `FIREBASE_CONFIG`, `SYNC_KEYS`, `syncPush`, `syncPull`, `diagChecks`, `lgSubmit` |
| 5064–5235 | multi-patient model | `ptsList`, `ptGet/ptSet`, `workApply`, `ptPersist`, `ptOpen`, `renderPts` |
| 5236–5340 | local mode, full backup/restore, boot | `localOnly`, `backupTudo`, `restauraTudo`, `boot` |
| 5342–5428 | home, BMI card, charts | `renderHome`, `chartSvg`, `drawChart` |
| 5429–5566 | longitudinal analysis | `achadoLRA` (KDIGO AKI), `achadosDRC`, `achadosVariacao`, `analiseLongitudinal` |
| 5566–5690 | history, profile, conditions/meds | `renderHistory`, `renderPerfil`, `MED_DEFS` |
| 5690–5740 | exam files in IndexedDB | `putFile`, `getFile`, `renderExames` |
| 5741–5790 | menstrual cycle | `phaseOf`, `renderCiclo`, `drawCal` |
| 5789–5855 | mood, weather (open-meteo, uses geolocation), daily check-in | `fetchWeather`, `renderMood`, `openCheckin` |
| 5855–5947 | body selection and GLB loading | `faixaEtaria`, `corpoChave`, `ASSET_V`, `loadBuf`, `MODELCACHE` |
| 5947–6100 | renderer, lights, env, body morphs | `tuneRenderer`, `studioEnv`, `morphBody`, `dressGeo` |
| 6098–6383 | organs: anatomical GLB + drawn fallbacks | `Ycm`, `MARK_POS`, `anatCarregar`, `organMesh`, `encaixaGeo`, `addOrgans` |
| 6384–6535 | skin shader, breathing ("vida") | `BODY_FRAG`, `VIDA_GLSL`, `bodyShader`, `skinMaterial`, `respDaIdade` |
| 6536–6830 | garments, face texture, tinting | `buildPatch`, `garmentGeo`, `rostoTextura`, `tintModel` |
| 6830–6960 | home mini-avatar, main avatar scene, floor | `buildHomeBody`, `initThree`, `pisoSombra`, `buildAvatarBody` |
| 6978–7053 | input: drag, pinch, pick; system sheet | `pick`, `selectSystem`, `refreshMarker` |
| 7054–7113 | findings (wounds/pain) storage, photo compression | `achados`, `fotos`, `reduzirFoto` (640 px, q 0.62, 700 KB cap) |
| 7114–7250 | skin UV anchoring | `montaUvIndex`, `pontoDoUv`, `nomeDaRegiao` |
| 7256–7900 | wound and pain records | `FER_*`, `DOR_*`, `ferReducao`, `ferQuatroSemanas`, `renderFerida`, `renderDor` |
| 7901–8100 | clinical calculators | `tfgCkdEpi2021`, `estagioG`, `categoriaA`, `KDIGO_RISCO`, `classePA` (BR 2025), `tendenciaAno`, `classeSpO2`, `gradGOLD`, `valorR`, `fib4`, `childPugh`, `meld3`, `meemFaixa`, `classeRankin` |
| 8101–8409 | per-system modules | `FISIO.{snc,gastro,resp,cardio,renal}`: fields, `calc(v,hist)`, `fonte` |
| 8410–8490 | module panel | `fisAplica`, `fisPainel` |
| 8491–8610 | system sheet, render loop | `renderSheet`, `loop` |

## Data model (localStorage)

Per-patient "work" keys (`SYNC_KEYS`), copied in and out of
`mybody_pt_<id>` when a patient is opened or closed:

`mybody_profile`, `mybody_systems_v1` (status, `log`, `fis[]` per system),
`mybody_clinical_v1`, `mybody_exams_v1`, `mybody_gyneco`, `mybody_mood_v1`,
`mybody_checkin_last`, `mybody_onbmed`, `mybody_achados_v1`, `mybody_fotos_v1`.

Global keys: `mybody_pts_v1` (patient list with summary status),
`mybody_cur_v1` (open patient), `mybody_local_v1` (no-account mode),
`mybody_sync_v1` (sync metadata).

A measurement in `SYS[id].fis[]` is `{ts, date, v: {inputs}, out: {status,
principal, serie, tags, conta, notas, risco}}`. `out.serie` is the number
plotted and used by the longitudinal analysis.

Hidden coupling: `Storage.prototype.setItem` is monkey-patched so that any
write to a `SYNC_KEYS` key schedules `ptPersist` + sync.
