from fastapi import FastAPI

app = FastAPI(title="Job Tracker API", version="0.1.0")


@app.get("/api/v1/health")
async def health():
    return {"status": "ok"}
