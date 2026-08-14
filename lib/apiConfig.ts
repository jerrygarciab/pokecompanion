/**
 * Centralized API base URL configuration.
 *
 * All client-side code that needs to call the backend API should import
 * `API_BASE` from this module instead of reading `process.env.EXPO_PUBLIC_API_URL`
 * directly or hardcoding paths like '/api'.
 *
 * Usage:
 *   import { API_BASE } from '../lib/apiConfig';
 *   fetch(`${API_BASE}/api/pokemon/list?limit=20`);
 *
 * The value resolves to:
 *   - In development: 'http://localhost:3000' (from EXPO_PUBLIC_API_URL env var)
 *   - In production: '' (empty string, meaning same-origin relative paths)
 *   - Fallback: '' if EXPO_PUBLIC_API_URL is not set
 */
export const API_BASE: string = process.env.EXPO_PUBLIC_API_URL ?? '';
