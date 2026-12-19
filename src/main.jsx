import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// Kích hoạt Google Fonts non-blocking (CSP-safe, không dùng inline handler trong HTML)
const fontLink = document.getElementById('google-fonts-outfit')
if (fontLink) {
  const enableFont = () => {
    fontLink.media = 'all'
  }
  if (fontLink.sheet) {
    enableFont()
  } else {
    fontLink.addEventListener('load', enableFont, { once: true })
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
