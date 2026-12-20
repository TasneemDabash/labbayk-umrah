import { createRoot } from 'react-dom/client'
import App from './App'
import { initializeStore } from './database/store'
import { initializeOffline } from './offline/client'
import './styles/fonts.css'
import './styles/base.css'
import './styles/home.css'
import './styles/features.css'

initializeStore()
initializeOffline()
const root = document.getElementById('root')
if (root) createRoot(root).render(<App/>)
