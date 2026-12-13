# Weather App

A full-stack weather application by **Krisha Padariya**. Search for a place, check current conditions and a five-day forecast, then save and manage weather records.

## Screenshots

### Current weather and forecast

![Weather App showing current weather, five-day forecast, and saved records](docs/screenshots/weather-app-with-forecast.png)

### Location search screen

![Weather App showing location search controls and saved records](docs/screenshots/weather-app-search-screen.png)

## Features

- Search by city, postal code, landmark, or GPS coordinates; use your device location.
- View current conditions and a five-day forecast.
- Save forecasts for a selected date range. The app validates dates and locations.
- View, search, edit, and delete saved records.
- Export saved data as JSON, CSV, or PDF.
- Open the selected location in Google Maps.
- Read about PM Accelerator in the app’s Info panel.
- Store records in `data/weather_records.json`.

## Built with

- React and Vite for the client
- Node.js and Express for the server
- WeatherAPI.com for place search and weather forecasts
- Unsplash for the weather background images

## Run locally in VS Code

You need Node.js 20 or newer and npm.

1. Open this project folder in VS Code.
2. Open **Terminal → New Terminal** and install packages:

   ```powershell
   npm install
   ```

3. Create your local environment file:

   ```powershell
   Copy-Item .env.example .env
   ```

4. Open `.env` and add your WeatherAPI key:

   ```env
   WEATHER_API_KEY=your_key_here
   PORT=5000
   ```

5. Start the client and server:

   ```powershell
   npm run dev
   ```

Open the Vite address printed in the terminal, usually [http://localhost:5173](http://localhost:5173). The API server runs on port `5000`.

Keep `.env` private. It is ignored by Git; do not upload your API key.

## Data and project information

Saved records and their forecast details are stored in `data/weather_records.json`. The app creates the JSON file if it does not exist.

**Weather App by Krisha Padariya**

