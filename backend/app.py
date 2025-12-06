from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
import websockets
import asyncio
import uvicorn
import os
from openai import OpenAI
from dotenv import load_dotenv
import modified_realtime_transcription

load_dotenv()


# Set up cors
app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.websocket("/ws/transcribe/")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    print("WebSocket connection accepted")

    # Create an instance of the RealtimeTranscription class
    service = modified_realtime_transcription.WebSocketTranscriptionService(
        service_type="openai",
        model='gpt-4o-transcribe',
        noise_reduction=None,
        turn_threshold=0.5,
        turn_prefix_padding_ms=300,
        turn_silence_duration_ms=500,
        include_logprobs=True,
    )

    service.is_recording = True

    try:
        await service.setup_websocket_connection(websocket)
    except WebSocketDisconnect:
        print("WebSocket disconnected")
    except Exception as e:
        print(f"Error: {e}")
    finally:
        service.is_recording = False


@app.get("/")
async def root():
    return {"message": "Transcription WebSocket Server is running."}
 
@app.get("/health")
async def health_check():
    """Check if API key is configured"""
    api_key = os.getenv('OPENAI-API-KEY')
    return {
        "status": "healthy",
        "api_key_configured": bool(api_key)
    }