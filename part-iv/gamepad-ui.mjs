const labels=Object.freeze({
  yawLeft:'Yaw left', yawRight:'Yaw right', pitchUp:'Pitch up', pitchDown:'Pitch down',
  rollLeft:'Roll left', rollRight:'Roll right', throttleUp:'Impulse / thrust +',
  throttleDown:'Impulse / thrust −', throttleToggle:'Toggle throttle', impulseToggle:'Toggle impulse', impulse:'Impulse',
  strafeLeft:'Strafe left', strafeRight:'Strafe right', liftUp:'Lift up', liftDown:'Lift down',
  brake:'Brake', dock:'Dock', beacon:'Deploy beacon', dropProbe:'Drop probe', camera:'Change camera',
  pause:'Pause', launch:'Launch', restart:'Restart', fire:'Phasers', torpedo:'Torpedoes',
  target:'Select target', shield:'Shields', warp:'Warp',
});
const defaultActions=['yawLeft','yawRight','pitchUp','pitchDown','rollLeft','rollRight',
  'throttleUp','throttleDown','throttleToggle','strafeLeft','strafeRight','liftUp','liftDown',
  'brake','dock','beacon','dropProbe','camera','pause','launch','restart','fire','torpedo','target','shield','warp'];
const css=`
[data-kayock-pads]{min-width:0;margin:.4rem 0;font:inherit;color:inherit}
[data-kayock-pads] summary{cursor:pointer;font-weight:650;padding:.25rem 0}
[data-kayock-pads] .kp-panel{max-height:min(52vh,34rem);overflow:auto;overscroll-behavior:contain;padding:.65rem;border:1px solid #94a8bc66;border-radius:.65rem;background:#101723;color:#edf6ff;line-height:1.35}
[data-kayock-pads] p{margin:.4rem 0}
[data-kayock-pads] .kp-device{overflow-wrap:anywhere}
[data-kayock-pads] .kp-raw{white-space:pre-wrap;overflow-wrap:anywhere;font:small ui-monospace,monospace}
[data-kayock-pads] .kp-controls{display:flex;gap:.4rem;flex-wrap:wrap;margin:.5rem 0}
[data-kayock-pads] .kp-rows{list-style:none;padding:0;margin:0}
[data-kayock-pads] .kp-row{display:grid;grid-template-columns:minmax(5.8rem,1fr) minmax(4.8rem,auto) auto auto;align-items:center;gap:.32rem;padding:.25rem 0;border-top:1px solid #94a8bc38}
[data-kayock-pads] .kp-binding{font-size:.84em;color:#b6d8f7;overflow-wrap:anywhere}
[data-kayock-pads] button{font:inherit;font-size:.85em;min-height:2rem;padding:.2rem .45rem;white-space:nowrap;color:#edf6ff;background:#24364b;border:1px solid #8da7be;border-radius:.35rem}
[data-kayock-pads] button:disabled{opacity:.6}
[data-kayock-pads] button:not(:disabled){cursor:pointer}
[data-kayock-pads] summary:focus-visible,[data-kayock-pads] button:focus-visible{outline:3px solid #ffcf6c;outline-offset:2px}
[data-kayock-pads] .kp-note{font-size:.88em;color:#b6d8f7}
@media(max-width:350px){[data-kayock-pads] .kp-row{grid-template-columns:1fr 1fr auto auto;gap:.18rem}}
`;
const number = value => Number.isFinite(value)? Number(value).toFixed(2) : '—';
function describe(binding) {
  if(!binding) return 'Unbound';
  if(Array.isArray(binding)) return binding.map(describe).join(' / ');
  if(binding.type==='axis') return `Axis ${binding.index} ${binding.direction<0?'−':'+'}`;
  if(binding.type==='button') return `Button ${binding.index}${binding.direction<0?' (off position)':''}`;
  return 'Unbound';
}

/**
 * Shared standalone mapping panel. Call update(snapshot) after the game polls
 * its controller, so edge-triggered gameplay actions are not consumed here.
 * Optionally pass an array of supported action IDs in {actions}.
 */
export function mountGamepadUI(root,controller,{actions=defaultActions}={}) {
  if(!root?.ownerDocument || !controller) throw new TypeError('Gamepad UI needs a DOM element and controller');
  const doc=root.ownerDocument;
  function make(tag,text,className) {
    const el=doc.createElement(tag);
    if(text!==undefined)el.textContent=text;
    if(className)el.className=className;
    return el;
  }
  function write(el,text) { if(el.textContent!==text)el.textContent=text; }
  function button(text,meaning,fn) {
    const b=make('button',text);
    b.type='button';
    if(meaning)b.setAttribute('aria-label',meaning);
    b.addEventListener('click',fn);
    return b;
  }
  const wrap=make('details');
  wrap.setAttribute('data-kayock-pads','');
  const header=make('summary','Gamepad mapping');
  const style=make('style',css);
  const panel=make('div',undefined,'kp-panel');
  const device=make('p','No controller detected. Plug it in and press a button to wake it.','kp-device');
  const raw=make('pre','Axes: —\nButtons: —','kp-raw');
  raw.setAttribute('aria-label','Live raw axis and button input, indexed from zero');
  const note=make('p','Let sticks rest and put switches in their off position before calibrating. Select Bind, then press and release a button or nudge and release the chosen axis. Bind opposite directions separately.','kp-note');
  const status=make('p','Choose an action to change its binding.','kp-note');
  status.setAttribute('role','status');
  status.setAttribute('aria-live','polite');
  status.setAttribute('aria-atomic','true');
  const controls=make('div',undefined,'kp-controls');
  const list=make('ul',undefined,'kp-rows');
  list.setAttribute('aria-label','Controller action bindings');
  let pending=null, sequence=0, gone=false, snapshot=null, last=0;
  const rows=new Map();
  const cancelButton=button('Cancel','Cancel controller capture',()=>cancel());
  cancelButton.disabled=true;
  const resetButton=button('Reset defaults','Reset all controller bindings to defaults',()=>{
    cancel(false);
    try { const ok=controller.reset(); say(ok===false?'Wake a connected controller before resetting.':'Default bindings restored.'); }
    catch { say('Could not restore the default bindings.'); }
    redraw(true);
  });
  const calibration=button('Calibrate center','Calibrate resting stick positions',()=>{
    cancel(false);
    if(!snapshot?.connected){say('Wake a connected controller before calibrating.');return;}
    try {
      const success=controller.calibrate?.();
      say(success===false?'Calibration did not complete.':'Stick center updated. Leave the sticks at rest before binding.');
    } catch { say('Could not calibrate the sticks.'); }
    redraw(true);
  });

  function say(message){write(status,message);}
  function cancel(notify=true) {
    if(!pending)return;
    ++sequence; pending=null;
    try {controller.cancel();} catch { /* Capture still clears visually. */ }
    if(notify)say('Binding canceled. The previous mapping is unchanged.');
    redraw(true);
  }
  function clear(id) {
    cancel(false);
    const label=labels[id]??id;
    try {
      const ok=typeof controller.clear==='function'?controller.clear(id):controller.bind(id,null);
      say(ok===false?`${label} could not be cleared.`:`${label} cleared.`);
    } catch {say(`${label} could not be cleared.`);}
    redraw(true);
  }
  async function bind(id) {
    cancel(false);
    const token=++sequence, label=labels[id]??id;
    pending=id;
    say(`Binding ${label}: press and release a button, or nudge and release an axis. Esc cancels.`);
    redraw(true);
    try {
      const binding=await controller.capture(id,10000);
      if(gone||token!==sequence)return;
      say(binding?`${label} mapped to ${describe(binding)}.`:`No input captured for ${label}. Existing binding unchanged.`);
    } catch {
      if(gone||token!==sequence)return;
      say(`Could not capture a binding for ${label}.`);
    }
    if(gone||token!==sequence)return;
    pending=null;redraw(true);
  }
  function escape(e) {
    if(e.key!=='Escape'||!pending)return;
    e.preventDefault();e.stopPropagation();cancel();
  }
  doc.addEventListener('keydown',escape,true);
  for(const id of new Set(actions)) {
    const label=labels[id]??id;
    const row=make('li',undefined,'kp-row');
    const name=make('span',label);
    const binding=make('span','Unbound','kp-binding');
    const trigger=button('Bind',`Bind ${label}`,()=>bind(id));
    const remove=button('Clear',`Clear ${label}`,()=>clear(id));
    row.append(name,binding,trigger,remove);
    list.append(row);
    rows.set(id,{binding,trigger,remove});
  }
  controls.append(cancelButton,calibration,resetButton);
  panel.append(device,note,raw,status,controls,list);
  wrap.append(header,style,panel);
  root.append(wrap);

  function redraw(force=false) {
    if(gone)return;
    const ts=globalThis.performance?.now?.()??Date.now();
    if(!force&&ts-last<100)return;
    last=ts;
    const connected=!!snapshot?.connected;
    const identity=connected?`${snapshot.id||'Unknown controller'} · ${snapshot.mapping||'raw/unmapped'}${snapshot.p220Captured?' · Axis 6 throttle preset (+1 idle)':''}`:
      'No controller detected. Plug it in and press a button to wake it.';
    write(header,connected?'Gamepad mapping · Connected':'Gamepad mapping');
    write(device,identity);
    if(wrap.open||force) {
      const axes=Array.from(snapshot?.axes??[]);
      const buttons=Array.from(snapshot?.buttons??[]);
      write(raw,`Axes (${axes.length}): ${axes.map((v,i)=>`A${i} ${number(v)}`).join('  ')||'—'}\nButtons (${buttons.length}): ${buttons.map((v,i)=>`B${i} ${number(v)}`).join('  ')||'—'}`);
    }
    let mappings={};
    try { mappings=controller.getBindings()??{}; } catch { /* UI still usable if storage is unavailable. */ }
    cancelButton.disabled=!pending;
    calibration.disabled=!connected||typeof controller.calibrate!=='function';
    for(const [id,{binding,trigger,remove}] of rows) {
      const mapped=mappings instanceof Map?mappings.get(id):mappings[id];
      const value=describe(mapped);
      write(binding,value);
      const label=labels[id]??id;
      trigger.setAttribute('aria-label',`Bind ${label}. Current binding: ${value}.`);
      trigger.setAttribute('aria-pressed',String(pending===id));
      write(trigger,pending===id?'Listening…':'Bind');
      remove.disabled=!mapped;
    }
  }
  function update(next) {
    if(next!==undefined) snapshot=next;
    else if(typeof controller.peek==='function') snapshot=controller.peek()??snapshot;
    redraw();
  }
  wrap.addEventListener('toggle',()=>redraw(true));
  if(typeof controller.peek==='function')snapshot=controller.peek()??null;
  redraw(true);
  return {
    update,
    isCapturing:()=>pending!==null,
    destroy(){
      if(gone)return;
      cancel(false);gone=true;
      doc.removeEventListener('keydown',escape,true);
      wrap.remove();
    }
  };
}
