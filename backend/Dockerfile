# Backend Dockerfile - Production Ready
# Multi-stage build for optimized image size and security

# Stage 1: Dependencies
FROM node:20-alpine AS deps
WORKDIR /app

# Install build dependencies
RUN apk add --no-cache python3 make g++

# Copy workspace package files
COPY package*.json ./
COPY backend/package*.json ./backend/
COPY shared/package*.json ./shared/

# Install dependencies with cache optimization
RUN npm ci --workspace=backend --workspace=shared --only=production && \
    npm cache clean --force

# Stage 2: Builder
FROM node:20-alpine AS builder
WORKDIR /app

# Install build dependencies
RUN apk add --no-cache python3 make g++

# Copy workspace package files
COPY package*.json ./
COPY backend/package*.json ./backend/
COPY shared/package*.json ./shared/

# Install all dependencies (including dev for building)
RUN npm ci --workspace=backend --workspace=shared

# Copy source code
COPY backend ./backend
COPY shared ./shared

# Build backend and shared packages
RUN npm run build --workspace=shared && \
    npm run build --workspace=backend && \
    npm cache clean --force

# Stage 3: Production Runtime
FROM node:20-alpine AS runner
WORKDIR /app

# Set production environment
ENV NODE_ENV=production
ENV NODE_OPTIONS="--max-old-space-size=512"

# Install dumb-init for proper signal handling
RUN apk add --no-cache dumb-init curl

# Create non-root user for security
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 backend

# Copy production dependencies from deps stage
COPY --from=deps --chown=backend:nodejs /app/backend/node_modules ./backend/node_modules
COPY --from=deps --chown=backend:nodejs /app/shared/node_modules ./shared/node_modules
COPY --from=deps --chown=backend:nodejs /app/node_modules ./node_modules

# Copy built application from builder stage
COPY --from=builder --chown=backend:nodejs /app/backend/dist ./backend/dist
COPY --from=builder --chown=backend:nodejs /app/backend/package*.json ./backend/
COPY --from=builder --chown=backend:nodejs /app/shared/dist ./shared/dist
COPY --from=builder --chown=backend:nodejs /app/shared/package*.json ./shared/
COPY --from=builder --chown=backend:nodejs /app/package*.json ./

# Create necessary directories with proper permissions
RUN mkdir -p /app/cache /app/logs && \
    chown -R backend:nodejs /app/cache /app/logs && \
    chmod 755 /app/cache /app/logs

# Switch to non-root user
USER backend

# Expose API port
EXPOSE 3001

# Set working directory
WORKDIR /app/backend

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
  CMD curl -f http://localhost:3001/health || exit 1

# Use dumb-init to handle signals properly
ENTRYPOINT ["/usr/sbin/dumb-init", "--"]

# Start application
CMD ["npm", "start"]
