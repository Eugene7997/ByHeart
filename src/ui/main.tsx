import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import Overlay from './hiddenMode/Overlay.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>{window.uiView === 'overlay' ? <Overlay /> : <App />}</StrictMode>,
)
