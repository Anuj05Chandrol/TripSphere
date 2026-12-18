FROM python:3.11-slim
WORKDIR /app
COPY python-services/requirements.txt .
RUN python -m venv /app/.venv && /app/.venv/bin/python -m pip install --no-cache-dir -r requirements.txt
COPY python-services .
USER 65534
CMD ["/app/.venv/bin/python","-m","uvicorn","main:app","--host","0.0.0.0","--port","8100"]
