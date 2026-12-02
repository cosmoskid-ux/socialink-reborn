(()=>{'use strict';
if(window.__socialinkReelStudioClean)return;
window.__socialinkReelStudioClean=true;
const style=document.createElement('style');
style.textContent='#si-reel-clean{position:fixed;inset:0;z-index:10100;background:#080711;color:#F7FBFD;display:none;font:14px/1.4 Inter,system-ui,sans-serif}#si-reel-clean.open{display:block}#si-reel-clean button{border:1px solid #ffffff22;background:#171225;color:#F7FBFD;border-radius:10px;padding:8px 12px;font:inherit}#si-reel-clean header{height:54px;display:flex;align-items:center;gap:12px;padding:0 12px;background:#100d1b;border-bottom:1px solid #ffffff18}#si-reel-clean strong{font-size:14px}#si-reel-clean .blank{height:calc(100% - 54px)}';
document.head.append(style);
const root=document.createElement('section');root.id='si-reel-clean';
root.innerHTML='<header><button type="button" id="si-reel-back" aria-label="Back">←</button><strong>Reel Studio</strong></header><div class="blank"></div>';
document.body.append(root);
function close(){root.classList.remove('open');document.body.style.overflow=''}
function open(){root.classList.add('open');document.body.style.overflow='hidden'}
root.querySelector('#si-reel-back').addEventListener('click',close);
window.SocialinkReelStudio={open,close,version:'clean-slate'};
})();