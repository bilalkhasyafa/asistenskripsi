import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {initTrackingPixels} from './utils/analyticsPixels.ts';

initTrackingPixels();

createRoot(document.getElementById('root')!).render(<App />);
