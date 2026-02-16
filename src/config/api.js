/**
 * API Configuration
 * 
 * Centralized configuration for backend API endpoints.
 * Uses environment variables with fallback to localhost for development.
 */

// Get the API URL from environment variables, default to localhost
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8001';

export const API_ENDPOINTS = {
    PROCESS_BATCH: `${API_BASE_URL}/api/claims/process-batch`,
    PROCESS_BATCH_STREAM: `${API_BASE_URL}/api/claims/process-batch-stream`,
};

// Export the base URL for custom endpoints
export const API_URL = API_BASE_URL;

// Log the current API configuration in development
if (import.meta.env.DEV) {
    console.log('🔧 API Configuration:', {
        baseUrl: API_BASE_URL,
        source: import.meta.env.VITE_API_URL ? 'environment variable' : 'default (localhost)',
    });
}
