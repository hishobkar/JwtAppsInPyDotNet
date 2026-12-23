# Use a lightweight official Python runtime image (replace 3.12 with your version)
FROM python:3.12-slim

# Prevent Python from writing .pyc files and ensure logs flush immediately
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

# Set the working directory inside the container
WORKDIR /app

# Copy only requirements.txt first to cache installed dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy the rest of your application code
COPY . .

# Run the application (adjust if using FastAPI/Uvicorn, Flask, or Streamlit)
# CMD ["python", "main.py"]
EXPOSE 80
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "80"]
