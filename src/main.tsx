
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import './styles/bright.css'

// The retired code canvas kept a GitHub access token here. Nothing uses it now, so don't leave it behind.
try {
  localStorage.removeItem('carol_github_pat');
} catch {
  // storage unavailable
}

// Remove dark mode class addition
createRoot(document.getElementById("root")!).render(<App />);
