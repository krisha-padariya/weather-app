// FILE: server.js
// Express server providing geocoding, weather, CRUD (file-based), and exports (JSON/CSV/PDF).

const express = require('express');
const fileSystem = require('node:fs');
const fs = fileSystem.promises;
const path = require('path');
const axios = require('axios');
const { v4: uuidv4 } = require('uuid');
const cors = require('cors');
const { createObjectCsvStringifier } = require('csv-writer');
const PDFDocument = require('pdfkit');

const app = express();
app.use(cors());
app.use(express.json());

function loadLocalEnvironment() {
  const envFile = path.join(__dirname, '.env');
  if (!fileSystem.existsSync(envFile)) return;
  for (const line of fileSystem.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!match || process.env[match[1]] !== undefined) continue;
    const value = match[2].replace(/^(['"])(.*)\1$/, '$2');
    process.env[match[1]] = value;
  }
}

loadLocalEnvironment();
const WEATHER_API_KEY = process.env.WEATHER_API_KEY || '';
const API_BASE = 'https://api.weatherapi.com/v1';

function weatherApiUrl(endpoint, params = {}) {
  if (!WEATHER_API_KEY) {
    throw Object.assign(
      new Error('Add your WeatherAPI key to the WEATHER_API_KEY field in .env, then restart the server.'),
      { status: 503 },
    );
  }
  const url = new URL(`${API_BASE}/${endpoint}`);
  url.searchParams.set('key', WEATHER_API_KEY);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  return url;
}

function apiError(err, fallback) {
  if (err.status) return { status: err.status, message: err.message || fallback };
  if (err.response?.status === 401 || err.response?.status === 403) {
    return { status: 503, message: 'WeatherAPI rejected the key. Check WEATHER_API_KEY in .env.' };
  }
  return {
    status: err.response?.status || 502,
    message: err.response?.data?.error?.message || err.message || fallback,
  };
}

const DATA_FILE = path.join(__dirname, 'data', 'weather_records.json');
const BACKUP_FILE = DATA_FILE + '.bak';
const PORT = process.env.PORT || 5000;

// Simple in-memory cache for weather responses (ttl ms)
const cache = new Map();
const CACHE_TTL = 10 * 60 * 1000; // 10 minutes

async function readDataFile() {
  try {
    const txt = await fs.readFile(DATA_FILE, 'utf8');
    return JSON.parse(txt || '[]');
  } catch (err) {
    if (err.code === 'ENOENT') {
      await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
      await fs.writeFile(DATA_FILE, '[]');
      return [];
    }
    console.error('readDataFile error', err);
    throw err;
  }
}

async function writeDataFile(records) {
  const temporaryFile = `${DATA_FILE}.tmp`;
  try {
    try {
      const exists = await fs.access(DATA_FILE).then(() => true).catch(() => false);
      if (exists) await fs.copyFile(DATA_FILE, BACKUP_FILE);
    } catch (e) { /* continue */ }
    await fs.writeFile(temporaryFile, `${JSON.stringify(records, null, 2)}\n`, 'utf8');
    await fs.rename(temporaryFile, DATA_FILE);
  } catch (err) {
    await fs.unlink(temporaryFile).catch(() => {});
    console.error('writeDataFile error', err);
    throw err;
  }
}

function cacheKey(lat, lon, start, end) {
  return `${lat}_${lon}_${start || ''}_${end || ''}`;
}

async function geocodeInput(input) {
  if (typeof input !== 'string' || input.trim().length < 2 || input.trim().length > 120) {
    throw Object.assign(new Error('Enter a location with 2 to 120 characters.'), { status: 400 });
  }
  const url = weatherApiUrl('search.json', { q: input.trim() });
  const res = await axios.get(url.toString(), { timeout: 10000 });
  if (res.data && res.data.length) {
    const g = res.data[0];
    return { 
      lat: g.lat, 
      lon: g.lon, 
      city: g.name, 
      country: g.country 
    };
  }
  throw Object.assign(new Error('Location not found. Try a city, postal code, landmark, or coordinates.'), { status: 404 });
}

async function fetchWeather(lat, lon) {
  const key = cacheKey(lat, lon, '', '');
  const now = Date.now();
  if (cache.has(key)) {
    const entry = cache.get(key);
    if (now - entry.ts < CACHE_TTL) return entry.data;
  }
  
  const url = weatherApiUrl('forecast.json', { q: `${lat},${lon}`, days: '5' });
  const res = await axios.get(url.toString(), { timeout: 12000 });

  // Transform WeatherAPI.com format to match our app's format
  const dailyForecasts = res.data.forecast.forecastday.map(day => ({
    dt: new Date(day.date).getTime() / 1000,
    temp: {
      min: day.day.mintemp_c,
      max: day.day.maxtemp_c
    },
    weather: [{
      main: day.day.condition.text,
      description: day.day.condition.text,
      icon: day.day.condition.icon.split('/').pop().replace('.png', '')
    }]
  }));

  const payload = {
    current: {
      temp: res.data.current.temp_c,
      feels_like: res.data.current.feelslike_c,
      humidity: res.data.current.humidity,
      wind_speed: res.data.current.wind_kph / 3.6, // Convert km/h to m/s
      weather: [{
        main: res.data.current.condition.text,
        description: res.data.current.condition.text,
        icon: res.data.current.condition.icon.split('/').pop().replace('.png', '')
      }],
      pressure: res.data.current.pressure_mb
    },
    daily: dailyForecasts
  };
  
  cache.set(key, { ts: now, data: payload });
  return payload;
}

// Basic validations for date range: start <= end, not past, max 5 days ahead
function validateDateRange(startStr, endStr) {
  if (!startStr || !endStr) return { ok: false, msg: 'Choose both a start and end date.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startStr) || !/^\d{4}-\d{2}-\d{2}$/.test(endStr)) {
    return { ok: false, msg: 'Enter valid dates.' };
  }
  const start = new Date(`${startStr}T00:00:00Z`);
  const end = new Date(`${endStr}T00:00:00Z`);
  if (isNaN(start) || isNaN(end) || start.toISOString().slice(0,10) !== startStr || end.toISOString().slice(0,10) !== endStr) return { ok: false, msg: 'Enter valid calendar dates.' };
  const localDate = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const today = localDate(new Date());
  if (startStr > endStr) return { ok: false, msg: 'End date must be on or after the start date.' };
  if (startStr < today) return { ok: false, msg: 'Dates cannot be in the past.' };
  const maxAllowed = new Date();
  maxAllowed.setDate(maxAllowed.getDate() + 4);
  if (endStr > localDate(maxAllowed)) return { ok: false, msg: 'Choose dates within the five-day forecast.' };
  return { ok: true };
}

// --- Routes ---
app.get('/api/geocode', async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.status(400).json({ error: 'q is required' });
  try {
    const g = await geocodeInput(q);
    res.json(g);
  } catch (err) {
    const failure = apiError(err, 'Location lookup failed.');
    res.status(failure.status).json({ error: failure.message });
  }
});

app.get('/api/weather', async (req, res) => {
  const { lat, lon } = req.query;
  if (!lat || !lon) return res.status(400).json({ error: 'lat and lon required' });
  try {
    const w = await fetchWeather(lat, lon);
    res.json(w);
  } catch (err) {
    console.error('weather error', err.message);
    const failure = apiError(err, 'Weather fetch failed.');
    res.status(failure.status).json({ error: failure.message });
  }
});

// Create record
app.post('/api/records', async (req, res) => {
  const { locationInput, dateRange } = req.body || {};
  if (!locationInput) return res.status(400).json({ error: 'locationInput required' });
  const dr = dateRange || {};
  const v = validateDateRange(dr.start, dr.end);
  if (!v.ok) return res.status(400).json({ error: v.msg });
  try {
    const geo = await geocodeInput(locationInput);
    const weather = await fetchWeather(geo.lat, geo.lon);
    const startDate = dr.start;
    const endDate = dr.end;
    const selectedForecast = (weather.daily || []).filter(day => {
      const forecastDate = new Date(day.dt * 1000).toISOString().slice(0, 10);
      return forecastDate >= startDate && forecastDate <= endDate;
    });
    if (!selectedForecast.length) throw Object.assign(new Error('No forecast is available for those dates.'), { status: 400 });
    // produce the record
    const now = new Date().toISOString();
    const record = {
      id: uuidv4(),
      locationInput,
      resolvedCity: geo.city || '',
      country: geo.country || '',
      lat: geo.lat,
      lon: geo.lon,
      dateRange: { start: startDate, end: endDate },
      currentWeather: weather.current || null,
      forecast: selectedForecast,
      createdAt: now,
      updatedAt: now
    };
    const records = await readDataFile();
    records.unshift(record);
    await writeDataFile(records);
    res.json(record);
  } catch (err) {
    const failure = apiError(err, 'Create failed.');
    res.status(failure.status).json({ error: failure.message });
  }
});

// Read records (with simple search q)
app.get('/api/records', async (req, res) => {
  const q = (req.query.q || '').toLowerCase();
  try {
    const records = await readDataFile();
    const filtered = records.filter(r => {
      if (!q) return true;
      return (
        (r.locationInput || '').toLowerCase().includes(q) ||
        (r.resolvedCity || '').toLowerCase().includes(q) ||
        (r.country || '').toLowerCase().includes(q)
      );
    });
    res.json(filtered);
  } catch (err) {
    res.status(500).json({ error: 'Read failed' });
  }
});

// Health check
app.get('/api/ping', (req, res) => {
  res.json({ ok: true, uptime: process.uptime() });
});

// Update record
app.put('/api/records/:id', async (req, res) => {
  const id = req.params.id;
  const { locationInput, dateRange } = req.body || {};
  try {
    const records = await readDataFile();
    const idx = records.findIndex(r => r.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Not found' });
    const existing = records[idx];
    // If locationInput changed, re-geocode and fetch weather
    let geo = { lat: existing.lat, lon: existing.lon, city: existing.resolvedCity, country: existing.country };
    if (locationInput && locationInput !== existing.locationInput) {
      geo = await geocodeInput(locationInput);
    }
    const dr = dateRange || existing.dateRange || {};
    const v = validateDateRange(dr.start, dr.end);
    if (!v.ok) return res.status(400).json({ error: v.msg });
    const weather = await fetchWeather(geo.lat, geo.lon);
    const startDate = dr.start || existing.dateRange.start;
    const endDate = dr.end || existing.dateRange.end;
    const selectedForecast = (weather.daily || []).filter(day => {
      const forecastDate = new Date(day.dt * 1000).toISOString().slice(0, 10);
      return forecastDate >= startDate && forecastDate <= endDate;
    });
    if (!selectedForecast.length) return res.status(400).json({ error: 'No forecast is available for those dates.' });
    const now = new Date().toISOString();
    const updated = Object.assign({}, existing, {
      locationInput: locationInput || existing.locationInput,
      resolvedCity: geo.city,
      country: geo.country,
      lat: geo.lat,
      lon: geo.lon,
      dateRange: { start: startDate, end: endDate },
      currentWeather: weather.current || existing.currentWeather,
      forecast: selectedForecast,
      updatedAt: now
    });
    records[idx] = updated;
    await writeDataFile(records);
    res.json(updated);
  } catch (err) {
    const failure = apiError(err, 'Update failed.');
    res.status(failure.status).json({ error: failure.message });
  }
});

// Delete record
app.delete('/api/records/:id', async (req, res) => {
  const id = req.params.id;
  try {
    const records = await readDataFile();
    const idx = records.findIndex(r => r.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Not found' });
    records.splice(idx, 1);
    await writeDataFile(records);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Delete failed' });
  }
});

// Exports: JSON (download), CSV, PDF
app.get('/api/exports/json', async (req, res) => {
  try {
    const data = await readDataFile();
    res.setHeader('Content-Disposition', 'attachment; filename=weather_records.json');
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: 'Export JSON failed' });
  }
});

app.get('/api/exports/csv', async (req, res) => {
  try {
    const data = await readDataFile();
    const csvStringifier = createObjectCsvStringifier({
      header: [
        {id: 'id', title: 'ID'},
        {id: 'locationInput', title: 'LocationInput'},
        {id: 'resolvedCity', title: 'City'},
        {id: 'country', title: 'Country'},
        {id: 'lat', title: 'Lat'},
        {id: 'lon', title: 'Lon'},
        {id: 'temp', title: 'CurrentTemp'},
        {id: 'humidity', title: 'Humidity'},
        {id: 'date', title: 'Date'},
        {id: 'createdAt', title: 'CreatedAt'}
      ]
    });
    const records = data.map(r => ({
      id: r.id,
      locationInput: r.locationInput,
      resolvedCity: r.resolvedCity,
      country: r.country,
      lat: r.lat,
      lon: r.lon,
      temp: r.currentWeather ? r.currentWeather.temp : '',
      humidity: r.currentWeather ? r.currentWeather.humidity : '',
      date: r.dateRange ? `${r.dateRange.start} to ${r.dateRange.end}` : '',
      createdAt: r.createdAt
    }));
    let csv = csvStringifier.getHeaderString() + csvStringifier.stringifyRecords(records);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=weather_records.csv');
    res.send(csv);
  } catch (err) {
    console.error('CSV export error', err);
    res.status(500).json({ error: 'CSV export failed' });
  }
});

app.get('/api/exports/pdf', async (req, res) => {
  try {
    const data = await readDataFile();
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=weather_records.pdf');
    const doc = new PDFDocument({ margin: 30, size: 'A4' });
    doc.pipe(res);
    doc.fontSize(18).text('Weather Records', { align: 'center' });
    doc.moveDown();
    data.forEach((r, i) => {
      doc.fontSize(10).text(`${i+1}. ${r.resolvedCity} (${r.locationInput}) — ${r.dateRange ? r.dateRange.start : ''} to ${r.dateRange ? r.dateRange.end : ''}`);
      if (r.currentWeather) {
        doc.fontSize(9).text(`   Temp: ${r.currentWeather.temp}°C, Feels: ${r.currentWeather.feels_like}°C, Humidity: ${r.currentWeather.humidity}%`);
      }
      doc.moveDown(0.2);
    });
    doc.end();
  } catch (err) {
    console.error('PDF export error', err);
    res.status(500).json({ error: 'PDF export failed' });
  }
});

// Serve static client in production (optional)
app.use(express.static(path.join(__dirname, 'client', 'dist')));

// Fallback — serve index.html for any non-API route (enables client-side routing)
app.get('*', async (req, res, next) => {
  // don't override API routes
  if (req.path.startsWith('/api')) return next();
  const indexPath = path.join(__dirname, 'client', 'dist', 'index.html');
  try {
    await fs.access(indexPath);
    // file exists — serve it
    res.sendFile(indexPath);
  } catch (err) {
    // index.html not present — likely client not built yet on the host
    console.error('client/dist/index.html not found on server:', indexPath);
    // return a helpful HTML page so the user sees instructions instead of generic 404
    res.status(200).send(`
      <html>
        <head><title>Client Not Built</title></head>
        <body style="font-family:Arial,Segoe UI,sans-serif;padding:30px;color:#111;background:#f7f9fc">
          <h2>Client build not found</h2>
          <p>The server could not find <code>client/dist/index.html</code>. This usually means the client build step didn't run during deployment.</p>
          <h3>How to fix</h3>
          <ol>
            <li>Ensure your Render (or host) build command runs: <code>npm --prefix client run build</code></li>
            <li>Ensure the start command is: <code>npm start</code> (or runs <code>node server.js</code>)</li>
            <li>Check deployment/build logs — look for Vite build output and "dist" creation.</li>
          </ol>
          <p>To build locally and test, run:</p>
          <pre>npm --prefix client run build
npm start</pre>
          <p>Once <code>client/dist/index.html</code> exists, reload this page.</p>
        </body>
      </html>
    `);
  }
});

app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
  if (!WEATHER_API_KEY) console.log('WeatherAPI is disabled until WEATHER_API_KEY is set in .env');
});
