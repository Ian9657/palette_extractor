import {traceRims,detailPlates} from './trace.js';
import {levels} from './levels.js';
// Loaded only after the player activates the lock. The page stays mounted.
const styles = document.createElement('link');
styles.rel = 'stylesheet';
styles.href = new URL('./play.css', import.meta.url);
const styled = new Promise((ok, fail) => {
    styles.onload = ok;
    styles.onerror = fail;
});
document.head.append(styles);

export async function enter(stage, session) {
    await Promise.all([styled, import('./depth.js'),
        session.scene === 'jelly' && import('./jelly/route.js')]);
    const startGame = await window.loadSignalGame();
    if (!session.valid()) return;
    const level=levels.find(l=>l.scene===session.scene);
    session.level=level;
    if(level.regions) {
        session.rims=traceRims(session.reference,session.cropTop,level.regions);
        session.details=detailPlates(session.reference,session.rims);
    }
    const { textures } = session;
    for (const key of ['bg','primary','secondary','accent','text','k']) {
        // Use the current proof, normalised to the route's coordinate system.
        const film = document.createElement('canvas');
        film.width = 1280;
        film.height = 720;
        if (textures[key]) film.getContext('2d').drawImage(textures[key],0,0,1280,720);
        textures[key] = film;
    }
    const dialog = document.createElement('dialog');
    // Keep the site's document-level paste handler from replacing this record.
    dialog.onpaste = event => event.stopPropagation();
    dialog.ondrop = event => event.preventDefault();
    dialog.className = 'signal-game';
    dialog.setAttribute('aria-label','SIGNAL · '+session.record);
    dialog.innerHTML = `
        <canvas tabindex="0" autofocus aria-label="A D 移动，W 跳到更远一层，S 跳到更近一层，空格跳跃，Shift 侧视，Esc 返回"></canvas>
        <div class="game-bar">
          <button id="hint" disabled></button>
          <button id="sound">M 声音开</button><button id="full">F 全屏 ⛶</button>
          <button class="return-proof">↩ 返回印版</button>
        </div>
        <div class="game-pad">
          <button data-game-key="KeyA">◀</button><button data-game-key="KeyD">▶</button>
          <button data-game-key="ShiftLeft">侧视</button>
          <button data-game-key="KeyW">跳远一层</button><button data-game-key="Space">同层跳</button>
          <button data-game-key="KeyS">跳近一层</button><button data-game-key="KeyR">重来</button>
        </div>`;
    if (session.scene === 'city') {
        dialog.querySelector('[data-game-key="Space"]').remove();
        dialog.querySelector('canvas').setAttribute('aria-label', '霓虹城市。W 跳远一层，S 跳近一层，A 向左，D 向右，Esc 返回');
    }
    const back=dialog.querySelector('.return-proof');
    if(session.campaign)back.textContent='↩ 选关';
    const advance=document.createElement('button');
    const last=level===levels.at(-1);
    advance.className='advance';
    advance.textContent=last?'完成 · 回到选关':'下一关  →  '+levels[levels.indexOf(level)+1].title;
    advance.hidden=true;
    dialog.append(advance);
    session.onWin=won=>{advance.hidden=!won};
    let onward=false;
    const page = document.documentElement;
    const initialFullscreen = document.fullscreenElement;
    const {scrollX,scrollY} = window;
    const origin = stage.getBoundingClientRect();
    const from = `translate(${origin.left}px,${origin.top}px) scale(${origin.width/innerWidth},${origin.height/innerHeight})`;
    const zoom = async reverse => {
        if (session.still) return;
        await dialog.animate([{transform:from, opacity:.2},{transform:'none',opacity:1}],
            {duration:320, easing:'cubic-bezier(.22,.65,.28,1)',direction:reverse?'reverse':'normal'}).finished;
    };
    let stop;
    document.body.append(dialog);
    page.classList.add('signal-playing');
    try {
        dialog.showModal();
        stop = startGame(dialog, session);
        const exit = new Promise(resolve => {
            advance.onclick=()=>{onward=true;resolve()};
            dialog.oncancel = e => {e.preventDefault();resolve()};
            dialog.querySelector('.return-proof').onclick = resolve;
        });
        await zoom(false);
        await exit;
        stop(); stop = null;
        if (!initialFullscreen && document.fullscreenElement) await document.exitFullscreen();
        await zoom(true);
        if(onward&&!session.campaign){
            const url=new URL('./play.html',import.meta.url);
            if(!last)url.hash=levels[levels.indexOf(level)+1].scene;
            location.href=url.href;
        }
        return onward;
    } finally {
        stop?.();
        dialog.close();
        dialog.remove();
        page.classList.remove('signal-playing');
        window.scrollTo({left:scrollX,top:scrollY,behavior:'instant'});
    }
}
