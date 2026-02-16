# Ngrok Setup Guide

This guide explains how to set up ngrok tunneling for both the frontend and backend services, allowing external users to access your Medical OCR application.

## Overview

The application uses environment variables to configure the backend API URL. This allows you to:
- Run locally with `localhost` for development
- Expose both frontend and backend through ngrok for external access
- Keep your SSH tunnel and data fetching logic secure on your local system

## Prerequisites

1. **Install ngrok**: Download from [ngrok.com](https://ngrok.com/download)
2. **ngrok account**: Sign up for a free account to get your auth token
3. **Authenticate ngrok**: Run `ngrok authtoken YOUR_AUTH_TOKEN`

## Setup Instructions

### Step 1: Create Ngrok Configuration

The ngrok configuration file is located at:
- **macOS**: `/Users/YOUR_USERNAME/Library/Application Support/ngrok/ngrok.yml`
- **Linux/WSL**: `~/.ngrok2/ngrok.yml`

Add the tunnel definitions to your existing config file:

```yaml
tunnels:
  frontend:
    proto: http
    addr: 5173
  backend:
    proto: http
    addr: 8001
```

**Note**: 
- Port 5173 is the Vite dev server default port
- Port 8001 is the backend FastAPI server
- If using Docker, frontend would be port 8080 instead of 5173

### Step 2: Start Your Application Services

#### Option A: Using Docker Compose (Recommended)

```bash
# Start all services (frontend, backend, ollama)
docker-compose up -d

# Check that services are running
docker-compose ps
```

The services will be available at:
- Frontend: `http://localhost:8080` (nginx serving the built React app)
- Backend: `http://localhost:8001`
- Ollama: `http://localhost:11434`

#### Option B: Development Mode

```bash
# Terminal 1: Start backend
cd backend_ocr
python main.py

# Terminal 2: Start frontend
npm run dev
```

The services will be available at:
- Frontend: `http://localhost:3000` (Vite dev server)
- Backend: `http://localhost:8001`

### Step 3: Start Ngrok Tunnels

Open a new terminal and start both tunnels:

```bash
ngrok start frontend backend
```

You'll see output like this:

```
Session Status                online
Account                       your-email@example.com
Version                       3.x.x
Region                        United States (us)

Forwarding                    https://abc123.ngrok-free.app -> http://localhost:3000
Forwarding                    https://def456.ngrok-free.app -> http://localhost:8001

Connections                   ttl     opn     rt1     rt5     p50     p90
                              0       0       0.00    0.00    0.00    0.00
```

**Important**: Note down both URLs:
- Frontend ngrok URL (e.g., `https://abc123.ngrok-free.app`)
- Backend ngrok URL (e.g., `https://def456.ngrok-free.app`)

### Step 4: Configure Frontend Environment

Update the `.env` file in your project root:

```bash
# .env
VITE_API_URL=https://def456.ngrok-free.app
```

**Replace** `https://def456.ngrok-free.app` with your actual backend ngrok URL from Step 3.

### Step 5: Restart Frontend (Development Mode Only)

If you're running in development mode with `npm run dev`, restart the dev server to pick up the new environment variable:

```bash
# Press Ctrl+C to stop the dev server
# Then restart it
npm run dev
```

**Note**: If using Docker Compose, you need to rebuild:

```bash
# Update .env with VITE_API_URL
# Then rebuild and restart
docker-compose up -d --build frontend
```

### Step 6: Access Your Application

Open your browser and navigate to the **frontend ngrok URL** (e.g., `https://abc123.ngrok-free.app`).

The frontend will now communicate with the backend through the ngrok tunnel!

## Configuration Details

### Environment Variables

The application uses the following environment variable:

- **`VITE_API_URL`**: Backend API base URL
  - **Default**: `http://localhost:8001` (if not set)
  - **For ngrok**: Set to your backend's ngrok URL
  - **Example**: `https://your-backend.ngrok-free.app`

### API Configuration

The frontend uses a centralized API configuration file at `src/config/api.js`:

```javascript
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8001';

export const API_ENDPOINTS = {
  PROCESS_BATCH: `${API_BASE_URL}/api/claims/process-batch`,
  PROCESS_BATCH_STREAM: `${API_BASE_URL}/api/claims/process-batch-stream`,
};
```

This ensures all API calls use the configured backend URL.

## Troubleshooting

### Issue: Frontend can't connect to backend

**Symptoms**: Network errors, CORS errors, or "Failed to fetch" errors

**Solutions**:
1. Verify the backend ngrok URL is correct in `.env`
2. Check that both ngrok tunnels are running (`ngrok start frontend backend`)
3. Ensure the backend service is running (`docker-compose ps` or check your terminal)
4. Restart the frontend dev server after changing `.env`

### Issue: Ngrok shows "Tunnel not found"

**Solution**: Make sure your `~/.ngrok2/ngrok.yml` file has the correct tunnel names (`frontend` and `backend`)

### Issue: CORS errors

**Symptoms**: Browser console shows CORS policy errors

**Solution**: The backend should already have CORS configured. If you still see errors, check `backend_ocr/main.py` for CORS middleware configuration.

### Issue: Environment variable not loading

**Symptoms**: Application still connects to localhost even after setting `VITE_API_URL`

**Solutions**:
1. Make sure the variable name starts with `VITE_` (required by Vite)
2. Restart the dev server after changing `.env`
3. Check the browser console for the API configuration log (in development mode)
4. For Docker: rebuild the frontend container with `docker-compose up -d --build frontend`

### Issue: Ngrok session expired

**Symptoms**: Tunnels stop working after some time

**Solution**: Free ngrok accounts have session limits. Restart ngrok with `ngrok start frontend backend`

## Port Reference

| Service | Local Port | Docker Port | Ngrok Tunnel |
|---------|-----------|-------------|--------------|
| Frontend (Dev) | 3000 | - | `frontend` tunnel |
| Frontend (Docker) | - | 8080 → 80 | `frontend` tunnel |
| Backend | 8001 | 8001 | `backend` tunnel |
| Ollama | 11434 | 11434 | Not exposed |

## Security Notes

1. **SSH Tunnel**: Your SSH tunnel remains completely private and only accessible to your local backend
2. **Data Fetching**: All data fetching logic runs securely on your local system
3. **Ngrok URLs**: These are public URLs - anyone with the URL can access your application
4. **Free Tier**: Ngrok free tier URLs change each time you restart ngrok
5. **Production**: For production use, consider ngrok paid plans or other deployment options

## Stopping Services

### Stop Ngrok
Press `Ctrl+C` in the ngrok terminal

### Stop Application

**Docker Compose**:
```bash
docker-compose down
```

**Development Mode**:
Press `Ctrl+C` in each terminal running the services

## Additional Resources

- [Ngrok Documentation](https://ngrok.com/docs)
- [Vite Environment Variables](https://vitejs.dev/guide/env-and-mode.html)
- [Docker Compose Documentation](https://docs.docker.com/compose/)
