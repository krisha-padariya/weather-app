import React, { useState } from 'react'

export default function WeatherForm({ onFetched, onSaved }){
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const today = new Date()
  const asDateInput = (date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  const [startDate, setStartDate] = useState(() => asDateInput(today))
  const [endDate, setEndDate] = useState(() => {
    const forecastEnd = new Date(today)
    forecastEnd.setDate(forecastEnd.getDate() + 4)
    return asDateInput(forecastEnd)
  })

  async function handleUseLocation(){
    if (!navigator.geolocation) return alert('Geolocation not supported');
    navigator.geolocation.getCurrentPosition(async (pos)=>{
      const coords = `${pos.coords.latitude},${pos.coords.longitude}`
      setInput(coords)
      await handleFetch(coords)
    }, (err)=>{ alert('Geolocation denied or failed') })
  }

  async function handleFetch(value){
    try{
      setLoading(true)
      const geoRes = await fetch(`/api/geocode?q=${encodeURIComponent(value)}`)
      if (!geoRes.ok) {
        const error = await geoRes.json().catch(() => ({}))
        throw new Error(error.error || 'Location lookup failed.')
      }
      const geo = await geoRes.json()
      const weatherRes = await fetch(`/api/weather?lat=${geo.lat}&lon=${geo.lon}`)
      if (!weatherRes.ok) {
        const error = await weatherRes.json().catch(() => ({}))
        throw new Error(error.error || 'Weather fetch failed.')
      }
      const weather = await weatherRes.json()
      onFetched({ geo, weather })
    }catch(e){
      alert('Fetch failed: ' + (e.message || e))
    }finally{ setLoading(false) }
  }

  async function handleSave(e){
    e.preventDefault()
    if (!input.trim()) return alert('Enter a location.')
    if (!startDate || !endDate) return alert('Choose a start and end date.')
    if (startDate > endDate) return alert('The end date must be on or after the start date.')
    try{
      setLoading(true)
      const body = { locationInput: input.trim(), dateRange: { start: startDate, end: endDate } }
      const res = await fetch('/api/records', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body) })
      if (!res.ok) {
        const err = await res.json().catch(()=>({error:'save failed'}))
        throw new Error(err.error || 'save failed')
      }
      const saved = await res.json()
      onSaved(saved)
      alert('Saved')
    }catch(e){ alert('Save failed: '+(e.message||e)) }
    finally{ setLoading(false) }
  }

  return (
    <form className="weather-form" onSubmit={handleSave}>
      <label>Location</label>
      <div className="row">
        <input value={input} onChange={e=>setInput(e.target.value)} placeholder="City, zip, lat,lon, or landmark" />
        <button type="button" onClick={handleUseLocation}>Use My Location</button>
      </div>
      <div className="actions">
        <button type="button" onClick={()=>handleFetch(input)} disabled={loading}>Fetch</button>
        <button type="submit" disabled={loading}>Save</button>
      </div>
      <div className="date-range-fields">
        <label htmlFor="forecast-start">From</label>
        <input id="forecast-start" type="date" value={startDate} min={asDateInput(new Date())} max={asDateInput(new Date(Date.now() + 4 * 86400000))} onChange={e=>setStartDate(e.target.value)} />
        <label htmlFor="forecast-end">Through</label>
        <input id="forecast-end" type="date" value={endDate} min={startDate} max={asDateInput(new Date(Date.now() + 4 * 86400000))} onChange={e=>setEndDate(e.target.value)} />
        <span>Choose the dates to save.</span>
      </div>
    </form>
  )
}
