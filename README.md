# 🎭 Micro-Drama Intelligence System Gateway

A modern, high-performance starter template pairing a **FastAPI backend** with a **React + TypeScript SPA (Vite)**. Featuring a state-of-the-art **glassmorphic telemetry dashboard** styled using pure Vanilla CSS, a real-time system connection monitoring loop, and an interactive POST payload request validator playground with a simulated stdout developer terminal.

---

## 🏗️ Repository Architecture

The project splits concerns cleanly into `backend/` and `frontend/` folders:

```text
Micro__Drama/
├── backend/                  # FastAPI Application
│   ├── .venv/                # Python Virtual Environment
│   ├── app/
│   │   ├── api/
│   │   │   └── endpoints.py  # Telemetry, Health, and Echo Endpoints
│   │   ├── core/
│   │   │   └── config.py     # CORS & Application Configurations
│   │   └── main.py           # FastAPI Init & CORS middleware
│   ├── requirements.txt      # Python dependencies
│   └── run.py                # Server runner script (uvicorn)
│
├── frontend/                 # React SPA (Vite + TypeScript)
│   ├── src/
│   │   ├── components/
│   │   │   ├── ApiPlayground.tsx  # Outgoing/Incoming Terminal Playground
│   │   │   └── StatusCard.tsx     # Latency & Telemetry indicators
│   │   ├── App.tsx           # Dashboard integration & Polling loops
│   │   ├── index.css         # Cosmic Dark Glassmorphism Styling System
│   │   └── main.tsx
│   ├── package.json          # Node dependencies
│   └── tsconfig.json
└── README.md
```

---

## ⚡ Quick Start Guide

Follow these simple steps to spin up the local development ecosystem:

### 1. Launch the FastAPI Backend

Open a terminal window and execute:
```bash
# Navigate to backend directory
cd backend

# Create virtual environment (if not already done)
python3 -m venv .venv

# Activate virtual environment
source .venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Start the uvicorn development server
python run.py
```
*The FastAPI application will spin up at **`http://localhost:8000`** with auto-reload enabled.*
*Explore the interactive Swagger API documentation at **`http://localhost:8000/docs`***.

### 2. Launch the React Frontend

Open a second terminal window and execute:
```bash
# Navigate to frontend directory
cd frontend

# Install package dependencies
npm install

# Start the Vite development server
npm run dev
```
*The React client will launch at **`http://localhost:5173`**.*

---

## 📡 API Specs (V1 Gateway)

The FastAPI server exposes the following endpoints under `/api/v1`:

### `GET /api/v1/health`
- **Purpose**: System health monitor. Measures connection status, runtime environment specifications, and server architecture details.
- **Sample Output**:
  ```json
  {
    "status": "online",
    "timestamp": 1779216131.988,
    "python_version": "3.12.3",
    "platform": "linux",
    "memory_usage_mb": "24.15 MB",
    "api_version": "v1.0.0"
  }
  ```

### `GET /api/v1/stats`
- **Purpose**: Returns simulated inference details representing the active AI models in the pipeline.
- **Sample Output**:
  ```json
  {
    "pipeline": {
      "status": "active",
      "active_models": ["YOLOv8-Scene", "Whisper-Subtitles", "Gemini-Summary"],
      "uptime_seconds": 184.5
    }
  }
  ```

### `POST /api/v1/echo`
- **Purpose**: Consumes and validates dynamic body parameters, responding with processed values.
- **Body Schema**:
  ```json
  {
    "message": "Action sequence detected",
    "client_name": "Web Dashboard",
    "intensity": 0.85
  }
  ```

---

## 🎨 Premium Styling details
- **Google Fonts Integration**: Styled using high-contrast sans-serif `Plus Jakarta Sans` and monospace `JetBrains Mono`.
- **Pure Vanilla CSS**: Responsive layout grid leveraging HSL variables and transparent backing layers to achieve glassmorphism.
- **Telemetry Indicators**: Pulse glows that cycle color depending on connection status and fetch latency (green for online, red for offline).
- **Interactive Terminal**: Code playgrounds with raw JSON parsing, timed HTTP round-trips, and descriptive loading animations.
