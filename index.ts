import { registerRootComponent } from 'expo';
import App from './src/FullAdventure';
import { startGameMaintenanceGate } from './src/domain/gameMaintenance';

// This product is written in Japanese. Browser auto-translation can replace
// React-managed text nodes, corrupt labels, and interfere with button events.
// Mark the whole web document as Japanese and opt it out of translation.
if (typeof document !== 'undefined') {
  const root = document.documentElement;
  root.lang = 'ja';
  root.setAttribute('translate', 'no');
  root.classList.add('notranslate');
  const meta = document.querySelector('meta[name="google"]') ?? document.createElement('meta');
  meta.setAttribute('name', 'google');
  meta.setAttribute('content', 'notranslate');
  if (!meta.parentNode) document.head.appendChild(meta);
}

const pathname = typeof window === 'undefined' ? '' : window.location.pathname.replace(/\/$/, '');
const hostedAdmin = process.env.EXPO_PUBLIC_KAZU_ONLINE_REVIEW === '1' && (pathname === '/kazu-no-tobira/admin' || pathname === '/admin');
const localAdmin = (__DEV__ || process.env.EXPO_PUBLIC_KAZU_REVIEW_BUILD === '1') && pathname === '/admin';
// The check screen's small-screen view is this same page in a frame.
const smallFrame = (hostedAdmin || localAdmin) && window.location.search.includes('kazuFrame=1') && window.parent !== window;
// A study page as the child sees it, in a frame of the admin page (C63).
const lessonFrame = (hostedAdmin || localAdmin) && window.location.search.includes('kazuLesson=') && window.parent !== window;
const Root = smallFrame ? require('./src/components/QuestionFrame').default
  : lessonFrame ? require('./src/components/LessonFrame').default
  : hostedAdmin || localAdmin ? require('./src/components/ServerQuestionReview').default : App;
// Dashboard invitations can use the root Site URL. Forward only Auth callback
// fragments, on the exact HTTPS game origin, to the dedicated account handler.
const accountCallback = process.env.EXPO_PUBLIC_KAZU_LEARNER_AUTH === '1' &&
  typeof window !== 'undefined' && window.location.origin === 'https://game.kazu-no-tobira.com' &&
  window.location.pathname === '/' && (() => {
    const p=new URLSearchParams(window.location.hash.slice(1));
    return p.has('access_token') && ['invite','signup','recovery','magiclink','email_change'].includes(p.get('type')??'') || p.has('error_code');
  })();
if(accountCallback)window.location.replace('/account/'+window.location.hash);
else {
  startGameMaintenanceGate();
  registerRootComponent(Root);
  // The link the administrator screen makes to add one of the owner's browsers.
  if (Root === App && typeof window !== 'undefined' && window.location?.hash.startsWith('#pair=')) {
    require('./src/components/OwnerPairing').showOwnerPairing();
  }
}
