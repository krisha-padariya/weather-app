import React, { useEffect, useState } from 'react'
import EditModal from './EditModal'

export default function RecordsTable({ refreshSignal, onChange }){
  const [records, setRecords] = useState([])
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState(null)
  const [viewing, setViewing] = useState(null)

  async function load(){
    try {
      const res = await fetch('/api/records?q='+encodeURIComponent(q))
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not load saved records.')
      setRecords(Array.isArray(data) ? data : [])
    } catch (error) {
      alert(error.message || 'Could not load saved records.')
    }
  }

  useEffect(()=>{ load() }, [refreshSignal])

  async function handleDelete(id){
    if (!confirm('Delete this record?')) return
    try {
      const res = await fetch(`/api/records/${id}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Delete failed.')
      onChange()
      load()
    } catch (error) {
      alert(error.message || 'Delete failed.')
    }
  }

  return (
    <div className="records">
      <div className="search-row">
        <input placeholder="Search records" value={q} onChange={e=>setQ(e.target.value)} />
        <button onClick={load}>Search</button>
      </div>
      <table>
        <thead><tr><th>City</th><th>Input</th><th>Temp</th><th>Date</th><th>Actions</th></tr></thead>
        <tbody>
          {records.map(r=> (
            <tr key={r.id}>
              <td>{r.resolvedCity} {r.country}</td>
              <td>{r.locationInput}</td>
              <td>{r.currentWeather ? Math.round(r.currentWeather.temp)+'°C' : '-'}</td>
              <td>{r.dateRange ? `${r.dateRange.start} – ${r.dateRange.end}` : ''}</td>
              <td>
                <div className="action-group">
                  <button className="action-view" onClick={()=>setViewing(r)}>View</button>
                  <button className="action-edit" onClick={()=>setEditing(r)}>Edit</button>
                  <button className="action-delete" aria-label={`Delete saved weather record for ${r.resolvedCity}`} onClick={()=>handleDelete(r.id)}>Delete</button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {editing && <EditModal record={editing} onClose={()=>{ setEditing(null); load(); onChange(); }} />}
      {viewing && (
        <div className="record-backdrop" role="presentation" onClick={() => setViewing(null)}>
          <section className="record-detail" role="dialog" aria-modal="true" aria-labelledby="record-detail-title" onClick={event => event.stopPropagation()}>
            <button className="record-detail-close" aria-label="Close record details" onClick={() => setViewing(null)}>×</button>
            <p className="record-detail-eyebrow">SAVED WEATHER</p>
            <h2 id="record-detail-title">{viewing.resolvedCity}{viewing.country ? `, ${viewing.country}` : ''}</h2>
            <p className="record-detail-meta">{viewing.dateRange?.start} – {viewing.dateRange?.end} · Search: {viewing.locationInput}</p>
            {viewing.currentWeather && <p className="record-current">Current: {Math.round(viewing.currentWeather.temp)}°C · {viewing.currentWeather.weather?.[0]?.description} · Humidity {viewing.currentWeather.humidity}%</p>}
            <div className="record-forecast-list">
              {(viewing.forecast || []).map(day => (
                <article className="record-forecast-day" key={day.dt}>
                  <strong>{new Date(day.dt * 1000).toLocaleDateString()}</strong>
                  <span>{day.weather?.[0]?.description || 'Forecast'}</span>
                  <span>High {Math.round(day.temp.max)}° · Low {Math.round(day.temp.min)}°</span>
                </article>
              ))}
            </div>
            <a href={`https://www.google.com/maps?q=${viewing.lat},${viewing.lon}`} target="_blank" rel="noreferrer">Open map ↗</a>
          </section>
        </div>
      )}
    </div>
  )
}
