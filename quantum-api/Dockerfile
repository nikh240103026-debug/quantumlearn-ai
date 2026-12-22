# Image for the quantum API itself (Render: choose "Docker" as the runtime,
# root directory quantum-api).
#
# The service runs as root ONLY so it can start each submission as a
# different unprivileged user: see process_sandbox.py. Submitted code never
# runs as root, and never runs at all unless the sandbox self-test passes.

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY main.py engine.py process_sandbox.py chip_view.py ./
# Saved chip data for the Real chip view (POST /chip-view).
COPY chips/ ./chips/

EXPOSE 8000
CMD ["sh", "-c", "exec uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000}"]
