// This harness uses the same offline browser scenario as the full release checks.
// Counts actual renderer-path draws, not requestAnimationFrame callbacks or GPU utilization.
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const url=new URL(process.argv[2]||'http://127.0.0.1:8747/');
if(url.protocol!=='file:'&&(url.protocol!=='http:'||url.hostname!=='127.0.0.1'))throw Error('Use a local preview file or loopback HTTP launcher.');
const scenario=process.argv[3]||'rescue';
if(!['rescue','trinary'].includes(scenario))throw Error('Choose rescue or trinary.');
const env={...process.env,GRAPHICS_CHECK:'1',GFX_SCENE:scenario,HARDWARE:process.env.HARDWARE||'1'};
if(url.protocol==='file:')env.STANDALONE_FILE=fileURLToPath(url);
else{delete env.STANDALONE_FILE;env.STARSHIP_URL=url.href;}
const child=spawn(process.execPath,[fileURLToPath(new URL('./browser-check.mjs',import.meta.url))],{env,stdio:'inherit'});
child.on('error',err=>{console.error(err.message);process.exitCode=1;});
child.on('exit',code=>{process.exitCode=code??1;});
