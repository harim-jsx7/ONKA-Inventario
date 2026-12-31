FROM node:22-alpine AS web
WORKDIR /build
COPY package*.json ./
RUN npm ci
COPY public ./public
COPY index.html main.jsx demo.js sample.json style.css ./
RUN npx vite build

FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY main.py test_api.py ./
COPY --from=web /build/dist ./dist
USER 10001
EXPOSE 8000
CMD ["uvicorn","main:app","--host","0.0.0.0","--port","8000"]
