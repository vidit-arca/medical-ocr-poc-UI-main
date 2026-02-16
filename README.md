# 🏥 Medical OCR POC — Docsy

An intelligent full-stack application for OCR, clinical insight extraction, and longitudinal patient summary generation from medical documents. Upload medical bills, lab reports, clinical notes, and referrals — get structured clinical insights powered by AI.

---

## ✨ Key Features

- **Multi-Document Batch Upload** — Drag & drop or select multiple files (PDF, JPG, PNG) at once
- **Real-Time SSE Progress** — Live streaming updates during processing via Server-Sent Events
- **AI-Powered OCR** — High-precision document OCR via LandingAI
- **Document Classification** — Automatic categorization (Lab Report, Clinical Notes, Referral, etc.)
- **Clinical Entity Extraction** — Structured patient data, findings, and date-driven insights
- **Longitudinal Patient Summary** — Chronological synthesis across multiple documents per patient
- **Multi-LLM Support** — Azure OpenAI, OpenAI, and Ollama (Mistral) with automatic fallback
- **Lab Data Validation** — Smart correction of OCR row-shifts using reference range anchoring

---

## 🏗 Architecture

```
┌─────────────────────┐     ┌─────────────────────────────┐
│   Frontend (React)  │────▶│    Backend (FastAPI :8001)   │
│   Vite + Tailwind   │ API │                             │
│   Port 5173 / 8080  │◀────│  ┌─────────┐ ┌───────────┐ │
└─────────────────────┘ SSE │  │LandingAI│ │ Classifier│ │
                            │  │  OCR    │ │  :3050    │ │
                            │  └─────────┘ └───────────┘ │
                            │  ┌─────────────────────────┐│
                            │  │   LLM Provider          ││
                            │  │ Azure OpenAI / OpenAI   ││
                            │  │ / Ollama (Mistral)      ││
                            │  └─────────────────────────┘│
                            └─────────────────────────────┘
```

| Component | Tech | Description |
|-----------|------|-------------|
| **Frontend** | React 19, Vite, TailwindCSS | Upload UI, batch dashboard, document viewer, sidebar navigation |
| **Backend** | FastAPI, Uvicorn | OCR orchestration, LLM integration, SSE streaming |
| **OCR** | LandingAI (`dpt-2-latest`) | High-precision medical document parsing |
| **LLM** | Azure OpenAI / OpenAI / Ollama | Clinical insight extraction & longitudinal summary |
| **Classifier** | External service (port 3050) | Document type classification |

---

## 📁 Project Structure

```
medical-ocr-poc-UI-main/
├── src/                        # Frontend source
│   ├── App.jsx                 # Main app with patient grouping logic
│   ├── components/
│   │   ├── UploadScreen.jsx    # Initial upload interface
│   │   ├── UploadModal.jsx     # Upload modal with progress tracking
│   │   ├── BatchDashboard.jsx  # Results dashboard with patient summaries
│   │   ├── DocViewer.jsx       # Individual document viewer
│   │   └── Sidebar.jsx         # Navigation sidebar
│   ├── config/
│   │   └── api.js              # Centralized API configuration
│   └── data.js                 # Mock data for development
├── backend_ocr/                # Backend source
│   ├── main.py                 # FastAPI app (OCR, LLM, SSE endpoints)
│   ├── requirements.txt        # Python dependencies
│   ├── Dockerfile              # Backend container
│   └── .env                    # Backend-specific env vars
├── .env                        # Root env vars (frontend + LLM config)
├── docker-compose.yml          # Full stack orchestration
├── Dockerfile                  # Frontend container (Nginx)
├── nginx.conf                  # Nginx config for frontend
└── NGROK_SETUP.md              # Remote access guide
```

---

## 🚀 Prerequisites

- [Node.js](https://nodejs.org/) v18+
- [Python](https://www.python.org/) 3.10+
- [Docker & Docker Compose](https://www.docker.com/) *(for containerized setup)*
- [Ollama](https://ollama.com/) *(only if using local LLM instead of Azure/OpenAI)*

---

## 🛠 Quick Start (Docker)

```bash
git clone <repository-url>
cd medical-ocr-poc-UI-main

# Configure environment
cp .env.example .env
# Edit .env with your API keys (see Configuration section)

# Launch all services
docker-compose up -d --build
```

| Service | URL |
|---------|-----|
| Frontend | http://localhost:8080 |
| Backend | http://localhost:8001 |
| Ollama | http://localhost:11434 |

---

## 💻 Development Setup

### 1. Backend

```bash
cd backend_ocr
python -m venv venv
source venv/bin/activate    # Windows: venv\Scripts\activate
pip install -r requirements.txt
python main.py              # Runs on http://localhost:8001
```

### 2. Frontend

```bash
# From root directory
npm install
npm run dev                 # Runs on http://localhost:5173
```

### 3. Ollama *(optional — only if LLM_PROVIDER=ollama)*

```bash
ollama serve
ollama pull mistral
```

---

## ⚙️ Configuration

### Root `.env` (Frontend + LLM)

```env
# Frontend API target
VITE_API_URL=http://localhost:8001

# LLM Provider: "azure" | "openai" | "ollama"
LLM_PROVIDER=azure

# Azure OpenAI (when LLM_PROVIDER=azure)
AZURE_OPENAI_API_KEY=your-azure-key
AZURE_OPENAI_ENDPOINT=https://your-resource.openai.azure.com/
AZURE_API_VERSION=2024-12-01-preview
AZURE_DEPLOYMENT_NAME=gpt-4.1-mini

# LandingAI OCR
LANDING_API_KEY=your-landing-ai-key
```

### Backend `backend_ocr/.env` (overrides)

```env
LANDING_API_KEY=your-landing-ai-key
```

> **Note:** The backend loads the root `.env` first, then `backend_ocr/.env` with override priority. The `LANDING_API_KEY` in `backend_ocr/.env` takes precedence.

---

## 🔌 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/claims/process-batch` | Process multiple documents (JSON response) |
| `POST` | `/api/claims/process-batch-stream` | Process with real-time SSE progress events |
| `POST` | `/api/claims/classify-document` | Classify a single document type |

---

## 🌐 Remote Access (Ngrok)

For external demos or testing, see the [Ngrok Setup Guide](./NGROK_SETUP.md).

---

## 📜 License

[Add License Information Here]
