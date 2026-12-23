
# Stage 1: Build Angular application
FROM node:22-alpine AS build

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci

# Copy application source code
COPY . .

# Build Angular application
# RUN npm run build
RUN npm run build && echo "===== BUILD OUTPUT =====" && find /app/dist -maxdepth 4 -type d


# Stage 2: Serve application using Nginx
FROM nginx:alpine AS runtime

# Remove default Nginx content
RUN rm -rf /usr/share/nginx/html/*

# Copy Angular build output
COPY --from=build /app/dist/jwt-demo-client/browser /usr/share/nginx/html

# Expose HTTP port
EXPOSE 80

# Start Nginx
CMD ["nginx", "-g", "daemon off;"]
