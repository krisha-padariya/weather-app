import React, { useEffect, useState } from 'react'
import WeatherForm from './components/WeatherForm'
import Forecast from './components/Forecast'
import RecordsTable from './components/RecordsTable'
import ExportButtons from './components/ExportButtons'
import './index.css'

export default function App() {
  const [current, setCurrent] = useState(null)
  const [forecast, setForecast] = useState([])
  const [locationMeta, setLocationMeta] = useState(null)
  const [recordsUpdatedAt, setRecordsUpdatedAt] = useState(Date.now())
  const [infoOpen, setInfoOpen] = useState(false)

  // handler when a fetch happens in WeatherForm
  function handleFetched({ geo, weather }){
    setCurrent(weather.current || null)
    setForecast((weather.daily || []).slice(0,5))
    setLocationMeta(geo)
  }

  return (
    <div className="app-root">
      <header className="hero" style={{backgroundImage: locationMeta ? `url(https://source.unsplash.com/1600x900/?${encodeURIComponent(locationMeta.city || 'weather')})` : undefined}}>
        <div className="hero-inner">
          <h1>Weather App</h1>
          <p className="sub">Current + 5-day forecast • Export CSV / PDF</p>
        </div>
        <button type="button" className="info-btn" onClick={() => setInfoOpen(true)}>Info</button>
      </header>

      <main className="container">
        <section className="left">
          <WeatherForm onFetched={handleFetched} onSaved={()=>setRecordsUpdatedAt(Date.now())} />
          <Forecast current={current} forecast={forecast} locationMeta={locationMeta} />
        </section>

        <aside className="right">
          <div className="records-header">
            <h2>Saved Records</h2>
            <ExportButtons onExported={()=>{}} />
          </div>
          <RecordsTable refreshSignal={recordsUpdatedAt} onChange={()=>setRecordsUpdatedAt(Date.now())} />
        </aside>
      </main>

      <footer className="footer">Weather App by <strong>Krisha Padariya</strong></footer>

      {infoOpen && (
        <div className="info-backdrop" role="presentation" onClick={() => setInfoOpen(false)}>
          <section className="info-dialog" role="dialog" aria-modal="true" aria-labelledby="info-title" onClick={event => event.stopPropagation()}>
            <button type="button" className="info-close" aria-label="Close information" onClick={() => setInfoOpen(false)}>×</button>
            <p className="info-eyebrow">ABOUT THIS PROJECT</p>
            <h2 id="info-title">Weather App</h2>
            <p>The Weather App provides current weather updates, a five-day forecast, location searches, and saved forecast history.</p>
            <p><strong>Developed by:</strong> Krisha Padariya</p>
            <h3>PM Accelerator</h3>
            <p>Product Manager Accelerator supports product management professionals at every career stage, helping them build their skills and achieve their career goals.</p>
            <h3>Data and image sources</h3>
            <p><a href="https://www.weatherapi.com/" target="_blank" rel="noreferrer">WeatherAPI.com</a> provides location and weather data. Background images are served by <a href="https://unsplash.com/" target="_blank" rel="noreferrer">Unsplash</a>.</p>
          </section>
        </div>
      )}
    </div>
  )
}
