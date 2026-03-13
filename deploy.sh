#!/bin/bash
set -euo pipefail

echo "🚀 Deploying Geek OJ Platform..."

# Pull latest code
git pull origin main

# Build and start services
docker-compose -f docker-compose.prod.yml up -d --build

# Wait for database
echo "⏳ Waiting for database..."
until docker exec geek_oj_db pg_isready -U postgres >/dev/null 2>&1; do
  sleep 2
done

# Run migrations
docker-compose -f docker-compose.prod.yml exec -T app npx prisma migrate deploy

echo "✅ Deployment complete!"
echo "📊 Check status: docker-compose -f docker-compose.prod.yml ps"
