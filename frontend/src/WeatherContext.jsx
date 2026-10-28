import { createContext, useContext, useEffect, useState } from 'react';
const WeatherContext = createContext(null);
export const useWeather = () => useContext(WeatherContext);
export function WeatherProvider({ children }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [pendingId, setPendingId] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(false);
  useEffect(() => {
    let disposed = false;
    let timer;
    let controller;
    async function poll() {
      controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetch('/api/dashboard', { signal: controller.signal });
        if (!response.ok) throw new Error(`API returned ${response.status}`);
        const next = await response.json();
        if (!disposed) { setData(next); setError(''); }
      } catch (err) {
        if (!disposed) setError('Cannot reach the API. Start the Express API in your WSL terminal.');
      } finally {
        clearTimeout(timeout);
        if (!disposed) timer = setTimeout(poll, 1500);
      }
    }
    poll();
    return () => { disposed = true; clearTimeout(timer); controller?.abort(); };
  }, []);
  async function publish(scenario) {
    setBusy(scenario || 'live'); setNotice(''); setPendingId('');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(scenario ? '/api/demo/scenarios' : '/api/weather/refresh', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(scenario ? { scenario } : {}), signal: controller.signal,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Request failed');
      setPendingId(result.eventId);
      setNotice(`${result.message}. Waiting for the detector; event ${result.eventId.slice(0, 8)}.`);
    } catch (err) { setNotice(err.name === 'AbortError' ? 'Request timed out. Check the API terminal before retrying.' : err.message); }
    finally { clearTimeout(timeout); setBusy(''); }
  }
  useEffect(() => {
    if (!pendingId) return;
    const completed = data?.events.find(event => event.eventType === 'WeatherProcessingCompleted' && event.sourceEventId === pendingId);
    if (completed) {
      setNotice(`Detector confirmed ${completed.data.hazardCount} hazard(s) for event ${pendingId.slice(0, 8)}.`);
      setPendingId('');
    }
  }, [data, pendingId]);
  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => { if (!busy) void publish(); }, 60000);
    return () => clearInterval(timer);
  }, [autoRefresh, busy]);
  return <WeatherContext.Provider value={{ data, error, busy, notice, publish, autoRefresh, setAutoRefresh }}>{children}</WeatherContext.Provider>;
}
export const time = value => value ? new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';
export const sourceLabel = source => source === 'simulation' ? 'SIMULATED' : source === 'open-meteo' ? 'OPEN-METEO' : 'EXTERNAL / UNLABELED';
