import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App.jsx'
import './index.css'

// Error Boundary: captura y registra excepciones de renderizado para que
// cualquier fallo no quede como pantalla en negro sin diagnóstico.
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    console.error('[Vision ICLVD] Error de renderizado capturado:', error, info);
  }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 24, color: '#f87171', background: '#0d0e12', fontFamily: 'monospace', fontSize: 14, minHeight: '100vh' }}>
          <h1 style={{ margin: '0 0 12px' }}>Error de renderizado</h1>
          <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
            {String(this.state.error?.message || this.state.error)}
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}

// Logs globales: cualquier excepción no capturada se imprime en la consola.
window.addEventListener('error', (e) => console.error('[Vision ICLVD] Error global:', e.error || e.message));
window.addEventListener('unhandledrejection', (e) => console.error('[Vision ICLVD] Promesa no controlada:', e.reason));

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <HashRouter>
        <App />
      </HashRouter>
    </ErrorBoundary>
  </React.StrictMode>,
)