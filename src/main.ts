import { registerOffline } from './offline';
import { startBooth } from './ui/booth';

const app = document.getElementById('app');
if (app instanceof HTMLElement) startBooth(app);
registerOffline();
