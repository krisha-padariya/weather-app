# Weather App - Tech Assessment 1 & 2

This project is a full-stack Weather App that fulfills the assessment requirements.

![Weather App forecast and saved records](docs/screenshots/weather-app-with-forecast.png)

![Weather App search screen with saved records](docs/screenshots/weather-app-saved-records.png)

- **Tech 1:** Current weather and five-day forecast, flexible location search, geolocation, and Google Maps integration.
- **Tech 2:** JSON file-based CRUD in `data/weather_records.json`, input validation, and JSON/CSV/PDF exports.

## Run locally

Requires Node.js and npm.

```powershell
npm install
Copy-Item .env.example .env
```

Add your WeatherAPI key to `.env` as `WEATHER_API_KEY=your_key_here`, then run:

```powershell
npm run dev
```

Open the client URL shown in the terminal (usually `http://localhost:5173`). The API server runs on port `5000`.

## Demo flow

1. Enter a location and fetch its weather.
2. Save the forecast and view it in Saved Records.
3. View, edit, or delete a record; export the records.

Weather and place data use WeatherAPI.com. The Info panel describes PM Accelerator.

**Weather App by Krisha Padariya**
