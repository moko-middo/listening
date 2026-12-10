import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { migrateFromEisakubun } from './lib/sync'

// 英作文ドリルの聞き取りタブ時代に、この端末にだけ残っている記録を引き継ぐ（1 回だけ）
migrateFromEisakubun()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// ホーム画面に追加したとき、オフラインでも開けるようにする
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {})
  })
}
