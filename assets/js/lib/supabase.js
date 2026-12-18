// The single Supabase client used by every page. The library itself is loaded by a
// <script> tag (assets/js/vendor/supabase.js) before any page module runs.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';

export const configured = !SUPABASE_URL.includes('YOUR-PROJECT') && !SUPABASE_ANON_KEY.includes('YOUR-ANON');

export const db = window.supabase.createClient(
  configured ? SUPABASE_URL : 'http://localhost:54321',
  configured ? SUPABASE_ANON_KEY : 'not-configured',
);
