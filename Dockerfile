FROM python:3.13-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    OPENBLAS_NUM_THREADS=1 \
    OMP_NUM_THREADS=1
WORKDIR /app
COPY requirements.lock ./
RUN pip install --no-cache-dir --only-binary=:all: -r requirements.lock
COPY src/ /app/src/
ENV PYTHONPATH=/app/src
USER 65532:65532
EXPOSE 8000
CMD ["uvicorn", "econolab.main:app", "--host", "0.0.0.0", "--port", "8000", "--limit-concurrency", "40", "--timeout-keep-alive", "5"]
