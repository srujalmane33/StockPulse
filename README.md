


# Use Cmd + k then press V to view the preview of this file 

# StockPulse AI — Retail Inventory Intelligence & Demand Forecasting Platform


A full-stack microservices web application that empowers retail store managers to upload historical sales CSVs, forecast 14-day product demand using Holt-Winters Exponential Smoothing, monitor stockout & overstock risks, compute smart Reorder Points (ROP), simulate promotional demand scenarios, and run live POS checkout deductions.

---

## Architecture & Tech Stack

```
┌───────────────────────────┐       multipart/form-data        ┌──────────────────────────┐
│  React + Vite + Tailwind  │ ───────────────────────────────▶ │  Node.js + Express API   │
│  Recharts · Lucide Icons  │ ◀─────────────────────────────── │  Multer · Mongoose       │
└───────────────────────────┘            JSON + KPIs           └────────────┬─────────────┘
                                                                            │ HTTP POST
                                                                            │ /predict-csv
                                                                            ▼
┌───────────────────────────┐                                  ┌──────────────────────────┐
│         MongoDB           │ ◀─────── Save Forecasts ──────── │  Python FastAPI ML       │
│  ProductForecast · POS    │          & POS Updates           │  Pandas · Statsmodels    │
└───────────────────────────┘                                  └──────────────────────────┘
```

- **`/client`** (`http://localhost:5173`): React 18, Vite, Tailwind CSS, Recharts, Lucide React, Axios.
- **`/server`** (`http://localhost:5000`): Node.js, Express.js, Mongoose, Multer (in-memory CSV upload), Form-Data.
- **`/ml-service`** (`http://localhost:8000`): Python 3, FastAPI, Uvicorn, Pandas, NumPy, Statsmodels (`ExponentialSmoothing`).

---

## Prerequisites

- **Node.js** >= 18 (`npm` >= 9)
- **Python** >= 3.10
- **MongoDB** running locally on `mongodb://127.0.0.1:27017` (or a MongoDB Atlas URI in `server/.env`)

---

## Local Setup & Running All 3 Services

### 1. Start MongoDB
Make sure MongoDB is running locally (example via Homebrew on macOS):
```bash
brew services start mongodb-community
```

### 2. Start the Python ML Microservice (`/ml-service`)
```bash
cd ml-service
python3 -m venv .venv
source .venv/bin/activate        # On Windows: .venv\Scripts\activate
pip install -r requirements.txt

# Generate realistic 60-day sample dataset (15 SKUs)
python generate_sample_data.py

# Run FastAPI ML service on port 8000
uvicorn main:app --reload --port 8000
```

### 3. Start the Node/Express Backend (`/server`)
Open a second terminal:
```bash
cd server
cp .env.example .env             # Edit MONGO_URI if using MongoDB Atlas
npm install
npm run dev
```
The API Gateway starts on `http://localhost:5000`.

> **macOS Note:** If port `5000` is occupied by macOS Control Center (AirPlay Receiver), either disable *AirPlay Receiver* in **System Settings → General → AirDrop & Handoff**, or set `PORT=5001` in `server/.env` and update the `/api` proxy target in `client/vite.config.js` to `http://localhost:5001`.

### 4. Start the React Frontend (`/client`)
Open a third terminal:
```bash
cd client
npm install
npm run dev
```
Open **`http://localhost:5173`** in your browser.

---

## Testing Out of the Box

1. Click **"Load Demo Dataset"** (or **"Run 1-Click Demo Dataset"**) on the landing screen to immediately run the 60-day, 15-SKU dataset through Express → FastAPI Holt-Winters ML → MongoDB.
2. Or click **"Download Sample CSV"** to download `sample_retail_sales_60d.csv` and drag-and-drop it into the CSV uploader.
3. Explore all three workspace tabs:
   - **Executive Dashboard:** KPI cards, 14-day demand forecast chart with **What-If Promo & Traffic Sliders**, searchable/filterable Inventory Action Table, and **Generate Purchase Order** modal.
   - **ROP & Markdown Optimizer:** Dynamic Reorder Point calculator (`ROP = (Avg Daily Demand × Lead Time) + Safety Stock`), Dead-Stock & Markdown recommendations (15%–30% off), and Purchase Order history.
   - **POS Billing Simulator:** Simulate real customer checkouts that deduct stock in MongoDB and trigger live stockout alerts.

---

## CSV Schema

Expected columns (case-insensitive):
- `date` (`YYYY-MM-DD`)
- `product_id` (e.g. `SKU-101`)
- `product_name`
- `units_sold` (integer/float)
- `price` (unit retail price)
- `current_stock` (units currently on hand)
