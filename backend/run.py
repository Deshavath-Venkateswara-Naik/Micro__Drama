import uvicorn
import os
import sys

# Ensure workspace root is in PYTHONPATH so backend.app imports resolve correctly
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

if __name__ == "__main__":
    print("Starting FastAPI Backend Server on http://localhost:8000...")
    print("API Documentation available at http://localhost:8000/docs")
    uvicorn.run("backend.app.main:app", host="0.0.0.0", port=8000, reload=True)
