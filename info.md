## Use Cmd + k then press V to view the preview of this file 



# StockPulse AI — Project Documentation & Vibe Log

> **Retail Inventory Intelligence & Demand Forecasting Platform**  
> **Problem Statement:** PS 09 · **Team:** NullPointers

---

## 1. Project Overview

| Attribute | Details |
| :--- | :--- |
| **Project Name** | StockPulse AI — Retail Inventory Intelligence & Demand Forecasting |
| **Problem Statement** | PS 09 |
| **Team** | NullPointers |
| **Deployment** | Frontend on Vercel · Express Gateway & Python ML Service on Render · MongoDB Atlas |

**Goal:** Empower retail store managers with an end-to-end full-stack and machine-learning platform to upload historical sales CSV datasets, detect stockout risks and demand anomalies, forecast 14-day SKU demand, tune Reorder Points (ROP) and dynamic markdowns, simulate POS billing and "What-If" promotions, track sales vs. purchase order expenses, and query an AI Executive Copilot.

---

## 2. Tech Stack & Architecture

### System Architecture

```text
┌─────────────────────────────────────┐
│   React + Vite + Tailwind (Vercel)  │
│  Framer Motion · Recharts · IndexedDB│
└──────────────────┬──────────────────┘
                   │ HTTPS / Gzip JSON & CSV
                   ▼
┌─────────────────────────────────────┐       ┌───────────────────────────────┐
│  Node.js + Express Gateway (Render) │──────▶│   MongoDB Atlas / Mongoose    │
│  Multer · Zlib · Background Jobs    │◀──────│  Forecasts · Cache · POS · PO │
└──────────────────┬──────────────────┘       └───────────────────────────────┘
                   │ HTTP POST /predict-csv
                   ▼
┌─────────────────────────────────────┐
│  Python FastAPI ML Engine (Render)  │
│  Statsmodels · scikit-learn · Pandas│
└─────────────────────────────────────┘
```

### Stack Breakdown

| Layer | Technologies & Libraries | Key Responsibilities |
| :--- | :--- | :--- |
| **Frontend** (`/client`) | React `18.3.1`, Vite `7.3.8`, Tailwind CSS `3.4.17` (`darkMode: "class"`), Framer Motion `15.0.3`, Recharts `2.15.0`, Lucide React `0.469.0`, Axios `1.7.9` | Editorial UI, dark/light theme (`ThemeContext.jsx`), mobile-responsive cards & bottom sheets, client-side CSV preview (`fastClientCsvParser.js`), SHA-256 + `IndexedDB` cache (`csvCache.js`), browser gzip compression |
| **Backend** (`/server`) | Node.js (ESM), Express `4.21.2`, Mongoose `8.9.5`, Multer `1.4.5-lts.1`, Form-Data `4.0.1`, CORS `2.8.5`, dotenv `16.4.7`, `node:zlib` | Fast CSV parsing (`fastCsvParser.js`), bulk MongoDB writes, `ForecastCache`, background ML job orchestrator, gzip request/response compression, POS & PO transactions, CSV-scoped expenses ledger, AI Copilot (`aiCopilot.js`) |
| **ML Service** (`/ml-service`) | Python `3.11.11`, FastAPI `0.115.6`, Uvicorn `0.34.0`, Pandas `2.2.3`, NumPy `2.2.1`, Statsmodels `0.14.4`, scikit-learn `1.6.1`, `python-multipart` `0.0.20` | Adaptive schema mapping, 4-model walk-forward tournament, `IsolationForest` anomaly detection, `KMeans` + ABC-XYZ segmentation, dynamic markdowns, cosine-similarity rescue bundles |

### ML Models & Algorithms (`ml-service/ai_engine.py`)

- **Model Tournament (`run_model_tournament`):** Evaluates candidate forecasters via walk-forward holdout backtesting (sMAPE & MAE) and selects the best-performing model per SKU:
  1. `holt_winters_seasonal` — `ExponentialSmoothing` (damped additive trend + 7-day additive seasonality)
  2. `random_forest_ml` — `RandomForestRegressor` (time index, day-of-week, weekend flag, lag-1, lag-7, and 7-day rolling mean with recursive 14-day forecasting)
  3. `exponential_smoothing_trend` — `ExponentialSmoothing` (damped additive trend)
  4. `moving_average` — 7-day moving average fallback
- **Anomaly Detection (`detect_demand_anomalies`):** Combines 7-day rolling Z-score residuals with `IsolationForest` (`n_estimators=30`, `contamination=0.05`) to identify `SPIKE` and `DROP` outliers.
- **Segmentation & Safety Buffers (`apply_abc_xyz_and_kmeans`):** Computes ABC revenue tiers (`78%` / `94%`), XYZ volatility tiers via Coefficient of Variation (`CV`), dynamic AI safety stock (`10%–35%`), and `KMeans` clustering (`StandardScaler`, 4 semantic clusters: `High-Velocity Stars`, `Steady Core Staples`, `Volatile Growth Movers`, `Slow-Moving / Excess Risk`).
- **Optimizers:** `optimize_dynamic_markdown` simulates `[10%, 15%, 20%, 25%, 30%, 35%]` clearance discounts; `generate_rescue_bundles` pairs overstock SKUs with high-velocity star partners using cosine similarity on daily sales vectors.

### API Endpoints

#### Express Gateway (`/server/routes/inventoryRoutes.js` & `/server/index.js`)

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Express, MongoDB connection state, and ML service health check |
| `GET` | `/api/inventory` | Scoped multi-store or single-store dashboard payload, KPIs, and active PO/POS records |
| `GET` / `POST` | `/api/inventory/stores` | List or create retail stores (with optional 60-day demo seeding) |
| `DELETE` | `/api/inventory/stores/:storeId` | Delete a store and its associated forecasts/transactions |
| `POST` | `/api/inventory/upload-csv` | Gzip-aware, cache-first CSV upload + bulk MongoDB write + async ML job |
| `POST` | `/api/inventory/activate-cache` | Restore a cached dataset in MongoDB using only its 64-byte `cacheKey` |
| `GET` | `/api/inventory/jobs/:jobId` | Poll background ML tournament & AI briefing status |
| `POST` | `/api/inventory/forecast/run` | Trigger ML forecast & AI briefing on active store slices |
| `GET` | `/api/inventory/ai/briefing` | Fetch AI Morning Executive Briefing for active store scope |
| `POST` | `/api/inventory/ai-copilot` | Natural-language inventory Q&A and supplier PO drafting |
| `POST` | `/api/inventory/load-sample` | Load single-store or 3-store network demo dataset |
| `GET` | `/api/inventory/sample-csv` | Download generated 60-day sample CSV |
| `POST` | `/api/inventory/products` | Append a new SKU directly into the active CSV and re-forecast |
| `GET` | `/api/inventory/export-csv` | Export updated CSV preserving original column headers |
| `PATCH` | `/api/inventory/products/:productId/apply-markdown` | Apply recommended clearance markdown price |
| `POST` | `/api/inventory/pos-checkout` | Deduct stock atomically in MongoDB and emit stockout alerts |
| `POST` | `/api/inventory/purchase-orders` | Generate a Purchase Order (and optionally receive stock immediately) |
| `PATCH` | `/api/inventory/purchase-orders/:poIdentifier/receive` | Mark an `ORDERED` PO as `RECEIVED` and add units to stock |
| `GET` | `/api/inventory/expenses` | POS sales vs. Purchase Order ledger scoped to the active CSV `batch_id` |

#### Python ML Microservice (`/ml-service/main.py`)

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` / `HEAD` | `/` | Service metadata and endpoint summary |
| `GET` / `HEAD` | `/health` | Service status and container RSS telemetry (`memory_mb`) |
| `GET` | `/sample-csv` | Generate synthetic 60-day retail sales CSV with configurable store profile |
| `POST` | `/predict-csv` | Full synchronous ML forecast, anomaly, segmentation, and bundle pipeline |
| `POST` | `/predict-csv-async` | Queue background ML prediction job |
| `GET` | `/jobs/{job_id}` | Poll async ML job status and result |

### End-to-End Data Flow

1. **Instant Browser Preview & Cache Check:** Dropping a CSV computes a Web Crypto SHA-256 `cacheKey` (`csvCache.js`). On an `IndexedDB` hit, the dashboard updates immediately and syncs MongoDB via `POST /api/inventory/activate-cache` (64-byte payload). On a miss, `fastClientCsvParser.js` parses the CSV in `< 20ms` to display baseline KPIs and charts without blocking.
2. **Compressed Upload & Bulk DB Write:** Files `>= 16 KB` are gzipped via `CompressionStream("gzip")` and uploaded to `POST /api/inventory/upload-csv`. Express decompresses via `zlib.gunzipSync`, checks `ForecastCache` before parsing, and on a miss bulk-writes baseline SKUs (`ProductForecast.insertMany` + `StoreIntelligence.bulkWrite`).
3. **Async ML Refinement & Briefing:** `runBackgroundMlJob` sends store slices to FastAPI `/predict-csv`, persists ML results and AI briefings in MongoDB (`ProductForecast`, `StoreIntelligence`, `ForecastCache`), and pushes updates to the UI via `/api/inventory/jobs/:jobId`.

---

## 3. Folder Structure & Key Modules

```text
.
├── README.md
├── info.md
├── client/
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   ├── vite.config.js
│   ├── public/
│   │   ├── apple-touch-icon.png
│   │   ├── favicon-32x32.png
│   │   ├── favicon.ico
│   │   └── favicon.png
│   └── src/
│       ├── App.jsx
│       ├── index.css
│       ├── main.jsx
│       ├── api/inventoryApi.js
│       ├── context/ThemeContext.jsx
│       ├── utils/
│       │   ├── csvCache.js
│       │   ├── fastClientCsvParser.js
│       │   └── formatters.js
│       └── components/
│           ├── AddProductTab.jsx
│           ├── AddStoreModal.jsx
│           ├── AiBriefingBanner.jsx
│           ├── AiCopilotDrawer.jsx
│           ├── AnalyticsChartsGrid.jsx
│           ├── CsvUploadBanner.jsx
│           ├── ExpensesTab.jsx
│           ├── ForecastAndSimulator.jsx
│           ├── InventoryTable.jsx
│           ├── KpiCards.jsx
│           ├── MotionPrimitives.jsx
│           ├── Navbar.jsx
│           ├── PosSimulatorTab.jsx
│           ├── PurchaseOrderModal.jsx
│           ├── RopMarkdownTab.jsx
│           ├── SkeletonDashboard.jsx
│           └── StoreSwitcherBar.jsx
├── server/
│   ├── .env.example
│   ├── index.js
│   ├── package.json
│   ├── models/
│   │   ├── DatasetSession.js
│   │   ├── ForecastCache.js
│   │   ├── PosTransaction.js
│   │   ├── ProductForecast.js
│   │   ├── PurchaseOrder.js
│   │   ├── Store.js
│   │   └── StoreIntelligence.js
│   ├── routes/inventoryRoutes.js
│   └── utils/
│       ├── aiCopilot.js
│       ├── fastCsvParser.js
│       └── inventoryMetrics.js
└── ml-service/
    ├── .python-version
    ├── ai_engine.py
    ├── generate_sample_data.py
    ├── main.py
    ├── requirements.txt
    └── data/sample_retail_sales_60d.csv
```

### Key Workspace Capabilities

- **Executive Dashboard:** 4-column typographic KPIs (`Total Inventory Value`, `Critical Stockout Alerts`, `Overstock / Rescue Bundles`, `Predicted 14-Day Demand`), 14-day demand forecast curve with Area/Bar toggle & CI band, multi-chart analytics grid (Treemap, Stacked Area, Scatter, Stock Movement Bars, Cover Heatmap, Portfolio Donut, Radar), store/category/region filters, and AI Morning Executive Briefing.
- **AI Segments, ROP & Markdowns:** K-Means + ABC-XYZ portfolio cards, interactive Reorder Point calculator (`ROP = (Avg Daily Demand × Lead Time) + Safety Stock`), PO generation modal, **AI Dead-Stock Rescue Bundles**, and elasticity-driven clearance markdowns.
- **POS Billing & Promo Simulators:** Live multi-item POS checkout deducting MongoDB stock with stockout alerts, plus an expandable "What-If" traffic boost (`-20%` to `+100%`) and promo discount (`0%` to `50%`) simulator.
- **Expenses & Orders:** Sales vs. Purchase Order financial ledger scoped strictly to the active CSV `batch_id`, supplier spend breakdown, CSV export, and inline **Mark Received** workflow.
- **CSV Onboarding, Copilot & Branding:** Sample CSV download, 1-click 3-store demo loader, manual SKU injection preserving original CSV headers, slide-over/bottom-sheet AI Copilot drawer, persistent Light/Dark mode toggle, and multi-size favicons in `client/public/` linked via `client/index.html`.

---

## 4. How It Was Built (Engineering Journey)

1. **Scoping & Architecture (`77d2dad`):** Defined PS 09 requirements and architected a decoupled MERN + Python FastAPI ML microservice stack.
2. **ML Pipeline & Backend Setup (`e7645bc`–`2fb4c72`):** Implemented adaptive CSV schema mapping, dirty-data cleaning, 4-model forecasting tournament, `IsolationForest` anomaly detection, `KMeans` + ABC-XYZ clustering, rescue bundles, and REST APIs.
3. **Multi-Store & Performance Optimization (`960f282`–`d57f200`):** Added multi-store switching and warehouse creation (`71446a6`), deterministic CSV session hashing (`44d683e`), non-blocking background ML jobs, `ForecastCache` + browser `IndexedDB` caching, gzip compression, and `< 20ms` client-side CSV previewing.
4. **Editorial UI Redesign, Dark Mode & Animations (`d57f200`):** Refactored into an editorial analytics layout (`#FFFFFF` / `#F8FAFC` light, `#090D16` / `#0F172A` dark, Slate `#0F172A`, Teal `#0D9488`, Coral `#E11D48`) with `framer-motion` (`DashboardStaggerContainer`, `BlurFadeUpBlock`, `layoutId="activeTabIndicator"`, `AnimatedCountUp`, `SpotlightSurface`, `LowStockPulseDot`, `AnimatedCheckmark`, `<MotionConfig reducedMotion="user">`) and Light/Dark theme persistence.
5. **Expenses Page & Favicon Setup (`d57f200`, `d2c67d4`):** Added the CSV-scoped **Expenses & Orders** financial tracker and generated rounded-square favicons in `client/public/`.
6. **Mobile Responsiveness (`320px–768px`):** Added stacked mobile header + 2×2 action grid, `.no-scrollbar` horizontal scrollable nav and filter pills, mobile card views (`block md:hidden`) replacing squished tables, `grid-cols-2` KPIs, responsive Recharts sizing, bottom-sheet modals/drawers, `pb-24` Copilot safe padding, and root `overflow-x-hidden`.
7. **Deployment & Reliability Fixes:** Normalized `VITE_API_URL` (`84ea005`), added Render cold-start retries (`aa3a959`), capped BLAS/OMP threads to `1` (`e532a02`), pinned Python `3.11.11` with `faulthandler` (`abecfaa`), added `HEAD` health probes (`ab5b5cd`), wired `tailwind.config.js` into `vite.config.js`, and deduplicated `bulkPersistSlices`.

---

## 5. Vibe Log (AI-Assisted Development Log)

| # | Date / Phase | Prompt / Goal | Tool Used | Output / Changes Made | Verification / Result |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `2026-12-08` · Phase 1 | Scaffold StockPulse AI for PS 09 with MERN + Python forecasting | Antigravity + Gemini | Built `client/`, `server/`, and `ml-service/` with Holt-Winters forecasts, MongoDB schemas, Inventory table, ROP, and POS tabs (`77d2dad`) | End-to-end demo upload, charts, and POS checkout verified locally |
| 2 | `2026-12-09` · Phase 2 | Add adaptive CSV parsing, ML tournament, IsolationForest, K-Means, Rescue Bundles, Copilot, and Render fixes | Antigravity + Gemini | Added `ai_engine.py`, `aiCopilot.js`, `SkeletonDashboard.jsx`, BLAS thread caps, Python `3.11.11` pin, `faulthandler`, `HEAD /health`, and `VITE_API_URL` normalization (`e7645bc`–`abecfaa`) | ML `/health` RSS telemetry (`memory_mb`) and cold-start retries verified |
| 3 | `2026-12-10`–`12-12` · Phase 3 | Add multi-store switching, warehouse creation, CSV SKU appending, and per-CSV history scoping | Antigravity + Gemini | Added `Store`, `DatasetSession`, CSV `batch_id` scoping, `AddProductTab.jsx`, `AddStoreModal.jsx`, and `StoreSwitcherBar.jsx` (`960f282`–`71446a6`) | Re-uploaded CSVs restored added SKUs cleanly; POS/PO lists scoped per CSV |
| 4 | `2026-12-18` · Phase 4 | Optimize CSV upload speed, redesign editorial UI with Framer Motion, add Dark/Light mode & Expenses page | Antigravity + Gemini | Built `fastCsvParser.js`, `fastClientCsvParser.js`, `csvCache.js` (`IndexedDB`), `ForecastCache`, gzip transfers, `MotionPrimitives.jsx`, `ThemeContext.jsx`, and `ExpensesTab.jsx` (`d57f200`) | `vite build` (`2520` modules), `node --check`, and `py_compile` exited `0`; committed to `main` |
| 5 | `2026-12-18` · Phase 5 | Add uploaded icon as browser tab favicon | Antigravity + Gemini | Generated `favicon.png`, `favicon-32x32.png`, `favicon.ico`, and `apple-touch-icon.png` in `client/public/`; linked in `client/index.html` (`d2c67d4`) | Visually inspected output PNG and verified assets in `client/dist/` |
| 6 | `2026-12-18` · Phase 6 | Make dashboard fully responsive across `320px–440px` phones and tablets | Antigravity + Gemini | Updated `Navbar.jsx`, `index.css` (`.no-scrollbar`), `KpiCards.jsx`, `StoreSwitcherBar.jsx`, mobile table cards (`Inventory`, `ROP`, `POS`, `Expenses`), Rescue Bundles, Recharts, bottom sheets, and `App.jsx` | `vite build` succeeded (`2521` modules in `2.81s`, exit code `0`) |
| 7 | `2026-12-18` · Phase 7 | Inspect repository and author structured `info.md` with Vibe Log | Antigravity + Gemini | Audited files, manifests, endpoints, ML models, and `git log`; formatted `info.md` at repository root | All paths, packages, endpoints, and commit hashes verified against repo |

---

## 6. Local Setup & Deployment Guide

### Prerequisites

- **Node.js** `>= 18` and **npm** `>= 9`
- **Python** `3.11.11` (`ml-service/.python-version`)
- **MongoDB** (local Community Server or MongoDB Atlas)

### Running Locally

**1. Python ML Microservice (`/ml-service`)**

```bash
cd ml-service
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python generate_sample_data.py
uvicorn main:app --reload --port 8000
```

**2. Node/Express Backend (`/server`)**

```bash
cd server
cp .env.example .env             # Configure MONGO_URI, PORT, ML_SERVICE_URL
npm install
npm run dev
```

**3. React Frontend (`/client`)**

```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173` in your browser (Vite proxies `/api` to the backend port configured in `client/vite.config.js`).

### Environment Variables

| Service | Variable | Required | Description |
| :--- | :--- | :--- | :--- |
| **Backend** (`/server/.env`) | `PORT` | Yes | Express server port (default `5000`; `5001` recommended on macOS to avoid AirPlay Receiver) |
| **Backend** (`/server/.env`) | `MONGO_URI` | Yes | MongoDB connection string |
| **Backend** (`/server/.env`) | `ML_SERVICE_URL` | Yes | FastAPI ML base URL (`http://127.0.0.1:8000` locally or Render ML URL) |
| **Backend** (`/server/.env`) | `GEMINI_API_KEY` | Optional | Enables generative natural-language answers in AI Copilot (falls back to deterministic analytics when unset) |
| **Frontend** (`/client/.env`) | `VITE_API_URL` | Production | Deployed Express backend URL for Vercel builds (auto-normalized to end with `/api`) |

### Deployment Notes

- **Vercel (Frontend):** Root directory `client`, build command `npm run build`, output directory `dist`, environment variable `VITE_API_URL` pointing to the Render Express gateway.
- **Render (Backend & ML Service):** Deploy `/server` (`npm start`) and `/ml-service` (`uvicorn main:app --host 0.0.0.0 --port $PORT`) as separate web services. `ml-service` pins Python `3.11.11` and limits BLAS/OMP threads (`=1`) for low-memory containers, while `/server` retries transient `502`/`503`/`504` cold starts automatically.
