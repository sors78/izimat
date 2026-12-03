/* IZIMAT 3.0 PRO — user-controlled PWA updates. */
import { registerSW } from 'virtual:pwa-register';

const createUpdateNotice=()=>{
  let notice=document.getElementById('izimat-update-notice');
  if(notice)return notice;
  notice=document.createElement('div');
  notice.id='izimat-update-notice';
  notice.setAttribute('role','status');
  notice.setAttribute('aria-live','polite');
  notice.innerHTML='<span>Доступно обновление IZIMAT 3.0 PRO</span><button type="button">Обновить</button><button type="button" aria-label="Закрыть">×</button>';
  Object.assign(notice.style,{
    position:'fixed',left:'50%',bottom:'max(16px, env(safe-area-inset-bottom))',
    transform:'translateX(-50%)',zIndex:'10000',display:'flex',alignItems:'center',
    gap:'12px',maxWidth:'calc(100vw - 24px)',padding:'10px 12px',
    border:'1px solid var(--line, #555)',borderRadius:'12px',
    background:'var(--panel, #202126)',color:'var(--text, #fff)',
    boxShadow:'0 8px 32px rgba(0,0,0,.24)',font:'600 12px system-ui'
  });
  const [update,close]=notice.querySelectorAll('button');
  [update,close].forEach(button=>Object.assign(button.style,{
    border:'1px solid var(--line, #555)',borderRadius:'8px',
    padding:'7px 10px',background:'var(--orange, #ff922b)',
    color:'#17191d',font:'700 11px system-ui',cursor:'pointer'
  }));
  close.addEventListener('click',()=>notice.remove());
  document.body.append(notice);
  return notice;
};

if('serviceWorker' in navigator && (location.protocol==='https:' || ['localhost','127.0.0.1','[::1]'].includes(location.hostname))) {
  // Remove the legacy 2.0.3 worker/cache before installing the Workbox 3.0 worker.
  const migrateLegacyWorker = async () => {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations
      .filter(registration => [registration.active, registration.waiting, registration.installing]
        .filter(Boolean)
        .some(worker => new URL(worker.scriptURL).pathname.endsWith('/service-worker.js')))
      .map(registration => registration.unregister()));
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys
        .filter(key => key === 'izimat-shell-v2.0.3')
        .map(key => caches.delete(key)));
    }
  };

  let updateSW;
  migrateLegacyWorker()
    .catch(error => console.warn('IZIMAT legacy cache migration failed:', error))
    .finally(() => {
      updateSW=registerSW({
        immediate:true,
        onNeedRefresh(){
          const notice=createUpdateNotice();
          const updateButton=notice.querySelector('button');
          updateButton.addEventListener('click',()=>updateSW(true),{once:true});
        },
        onOfflineReady(){
          document.documentElement.dataset.offlineReady='true';
        },
        onRegisterError(error){
          console.error('IZIMAT service worker registration failed:',error);
        }
      });
    });
}
