import {readFile,realpath} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const games=fileURLToPath(new URL('../games',import.meta.url));
const manifest=new Map([
  ['barramanv3', `
    index.html policy.js pilot.js presentation.css controls.css armor.css
    arenas.js combat-ink.js monuments.js phase-covers.js goldminer.js core-skills.js
    skill-art.js footwork.js armor.js music.js presentation.js controls.js
  `],
  ['geographygoldminer', `
    index.html policy.js styles.css exhibit-show.css exhibit-model.css tutorial.css
    christmas.css expedition.css cinema.css mine-fx.css survey.css content.js
    rock-lessons.js exhibit-lessons.js exhibit-reading-images.js quiz-bank.js
    holiday.js model-lab.js progress.js guidebook.js quiz.js exhibit-models.js
    monuments.js terrain.js artifacts.js studio-renderer.js audio.js cinema.js
    exhibit-model-viewer.js exhibit-show.js workshop.js outpost.js effects.js
    claw-motion.js tutorial.js hazards.js hazard-visuals.js game.js
  `]
]);

// Resolve only trusted manifest entries before the browser is created.
// Reject symlinks in the games directory, game folder or asset itself.
async function source(path) {
  if (await realpath(path) !== path) throw Error('Expected a regular training resource: '+path);
  return readFile(path,'utf8');
}

export async function preload(name) {
  if (!manifest.has(name)) throw Error('Specify a game folder');
  const env=await source(fileURLToPath(new URL(name+'.js',import.meta.url)));
  const responses=new Map();
  const files=manifest.get(name).trim().split(/\s+/).map(f=>name+'/'+f);
  for(const file of ['autopilot.js',...files]){
    let body=await source(join(games,file));
    if(file==='barramanv3/pilot.js') body+='\n'+env;
    if(file==='geographygoldminer/game.js') body=body.replace(/\}\)\(\);\s*$/,()=>env+'\n})();');
    const contentType=file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'text/html';
    responses.set('http://localhost/'+file,{body,contentType});
  }
  return responses;
}

// The request never becomes a filesystem path.
export function handleRequest(responses,route) {
  const request=route.request();
  const response=responses.get(request.url());
  if (request.method()!=='GET' || !response) return route.abort();
  return route.fulfill(response);
}
