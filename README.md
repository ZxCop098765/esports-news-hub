# Esports News Hub

A static bilingual (English/Bangla) esports news website using Supabase as its database.

## Current status
- Frontend is ready as a starter.
- Supabase read connection uses the public publishable key.
- News cards show only rows where `is_published = true`.
- Ad placement is a reserved placeholder, not an ad network integration.
- Automatic RSS collection is not enabled yet. Do not add an unverified feed or publish copied full articles.

## Configure Supabase
1. Open `config.js`.
2. Replace `YOUR_SUPABASE_PROJECT_URL` with your Supabase Project URL.
3. Replace `YOUR_SUPABASE_PUBLISHABLE_KEY` with the publishable key.
4. Save the file.

The publishable key is intended for public use. Never put a Supabase secret/service-role key in frontend files.

## Deploy on Netlify
1. Create a GitHub repository named `esports-news-hub` (Private is recommended).
2. Upload all files from this folder.
3. In Netlify, choose Add new site -> Import an existing project -> GitHub.
4. Select `esports-news-hub`.
5. Build command: leave blank.
6. Publish directory: `.`
7. Deploy.

## Important next work
Before enabling automatic news ingestion, choose reliable RSS sources and check each source's reuse terms. The automation should store short summaries and link to the original source, not copy full articles or images without permission.
