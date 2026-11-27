#!/bin/bash
set -e

echo "=== MEEVO Production Deployment ==="

# 1. Link to your production project
echo "uxyvggpkodqfxlqnqona"
read PROJECT_REF
supabase link --project-ref $PROJECT_REF

# 2. Push migrations to the cloud database
echo "Pushing database schema to production..."
supabase db push

# 3. Update the frontend to point to production
echo "https://uxyvggpkodqfxlqnqona.supabase.co"
read PROD_URL
echo "sb_publishable_Rw61nZnHuZ0BtTQQQ3hgAw_ooEc99je"
read PROD_KEY

# Update index.html dynamically
sed -i "s|const SUPABASE_URL =.*|const SUPABASE_URL = '$PROD_URL';|g" index.html
sed -i "s|const SUPABASE_ANON_KEY =.*|const SUPABASE_ANON_KEY = '$PROD_KEY';|g" index.html

echo "✅ Deployment complete! Your app now points to production."
echo "Run 'git add . && git commit -m \"chore: deploy to prod\" && git push' to save changes."