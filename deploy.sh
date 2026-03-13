#!/bin/bash
set -e

echo "🚀 Deploying Geek OJ Platform..."

# Pull latest code
git pull origin main

# Build and start services
docker-compose -f docker-compose.prod.yml up -d --build

# Wait for database
echo "⏳ Waiting for database..."
sleep 5

# Run migrations
docker-compose -f docker-compose.prod.yml exec app npx prisma migrate deploy

echo "✅ Deployment complete!"
echo "📊 Check status: docker-compose -f docker-compose.prod.yml ps"
